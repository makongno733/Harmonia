const abortError = () => Object.assign(new Error('Job cancelled.'), {name:'AbortError'});

// run receives an AbortSignal. A cancelled native helper must also be stopped by
// its adapter; a JS promise alone cannot interrupt native DSP or a child process.
export class JobQueue {
  #jobs = new Map(); #pending = []; #active = 0; #concurrency; #next = 0;
  constructor({concurrency = 1} = {}) {
    if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4) throw new Error('Invalid job concurrency.');
    this.#concurrency = concurrency;
  }
  submit({kind, revision, run}) {
    if (typeof kind !== 'string' || !kind.length || !Number.isSafeInteger(revision) || revision < 0 || typeof run !== 'function') throw new Error('Invalid job.');
    if (this.#pending.length + this.#active >= 64) throw new Error('Job queue is full.');
    const id = `job-${++this.#next}`;
    let resolve, reject;
    const result = new Promise((yes,no) => {resolve=yes; reject=no;});
    const job = {id,kind,revision,run,resolve,reject,controller:new AbortController(),state:'queued',progress:0};
    this.#jobs.set(id,job); this.#pending.push(job); this.#drain();
    return {id,result,cancel:() => this.cancel(id)};
  }
  status(id) {
    const job = this.#jobs.get(id);
    return job ? {id:job.id,kind:job.kind,revision:job.revision,state:job.state,progress:job.progress} : null;
  }
  forget(id) {
    const job = this.#jobs.get(id);
    if (!job || ['queued','running','cancelling'].includes(job.state)) return false;
    return this.#jobs.delete(id);
  }
  cancel(id) {
    const job = this.#jobs.get(id);
    if (!job || !['queued','running'].includes(job.state)) return false;
    job.controller.abort();
    if (job.state === 'queued') {
      this.#pending = this.#pending.filter(entry => entry !== job);
      job.state = 'cancelled'; job.reject(abortError());
    } else job.state = 'cancelling';
    return true;
  }
  #drain() {
    while (this.#active < this.#concurrency && this.#pending.length) {
      const job = this.#pending.shift(); this.#active++; job.state = 'running';
      const progress = value => {if (job.state === 'running' && Number.isFinite(value)) job.progress = Math.max(job.progress,Math.min(1,Math.max(0,value)));};
      Promise.resolve().then(() => {
        if (job.controller.signal.aborted) throw abortError();
        return job.run({signal:job.controller.signal,progress,revision:job.revision});
      }).then(value => {
        if (job.controller.signal.aborted) {job.state='cancelled'; job.reject(abortError());}
        else {job.state='succeeded'; job.progress=1; job.resolve(value);}
      },error => {
        job.state = job.controller.signal.aborted ? 'cancelled' : 'failed';
        job.reject(job.controller.signal.aborted ? abortError() : error);
      }).finally(() => {delete job.run; delete job.resolve; delete job.reject; this.#active--; this.#drain();});
    }
  }
}
