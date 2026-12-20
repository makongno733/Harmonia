import fs from 'node:fs/promises';
import {demoProject} from '../src/model.mjs';
import {migrateV1Project,validateSession,SessionStore,JobQueue,createDefaultRegistry,ENGINE_CANDIDATES} from '../src/foundation/index.mjs';

const session=migrateV1Project(demoProject());
const store=new SessionStore(session);
const harmony=session.tracks[1].id;
store.transact({expectedRevision:0,label:'Foundation example',origin:'assistant',scopeTrackIds:[harmony]},draft=>{draft.tracks[1].patterns[0].notes[0].velocity=.5;});
const queue=new JobQueue();
const job=queue.submit({kind:'session-validation',revision:store.revision,run:({revision})=>({revision,valid:!!validateSession(store.snapshot().session)})});
const result=await job.result;
const report={format:'museline-foundation-check',schemaVersion:2,checkedAt:new Date().toISOString(),sessionValid:result.valid,revision:result.revision,
  registeredEngines:createDefaultRegistry().list(),candidates:ENGINE_CANDIDATES,
  warning:'Experimental v2 data model only. Current desktop UI still opens/saves v1; no sample or vocal rendering backend is installed by this check.'};
await fs.mkdir('test-output',{recursive:true});
await fs.writeFile('test-output/foundation-example-v2.json',JSON.stringify(store.snapshot().session,null,2)+'\n');
await fs.writeFile('test-output/foundation-check.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
