# 后续制作系统的基础层

状态：2026-11-29，可运行、可测试的独立基础层。当前桌面原型仍使用 `src/model.mjs` 的 v1 工程；这里的 v2 数据尚未接入界面和文件菜单。不能把本目录存在视为完整 DAW、采样音源或歌声引擎已经完成。

## 入口与模块

统一入口是 `index.mjs`。

| 文件 | 已实现 | 尚未实现 |
|---|---|---|
| `time.mjs` | PPQ 与分段恒定速度的 tick／秒互转 | 渐变速度、SMPTE、音频调度 |
| `session.mjs` | v2 数据校验；v1 单向内存迁移；MIDI／音频／歌声轨、表情、CC、混音、资产的数据结构 | v2 文件读写、界面、MIDI 2.0/MPE 协议编解码 |
| `mixer.mjs` | dB 换算、输出与发送路由、反馈环校验 | 混音 DSP、效果器、侧链、延迟补偿 |
| `store.mjs` | 事务、校验失败回滚、版本冲突、整批撤销、AI 轨道范围与锁定保护 | 持久化日志、小节范围权限、界面接入 |
| `jobs.mjs` | 有限并发、排队、协作取消、进度、任务关联的工程版本 | 原生子进程管理、持久化队列、自动重试 |
| `engines.mjs` | 能力注册；已有 Web Audio 后端的惰性包装；未实现能力明确报错 | SF2/SFZ、OpenUtau、原生音频设备与插件宿主 |

```js
import {demoProject} from '../model.mjs';
import {migrateV1Project,SessionStore} from './index.mjs';
const store=new SessionStore(migrateV1Project(demoProject()));
const {revision,session}=store.snapshot();
store.transact({expectedRevision:revision,label:'修改和声力度',origin:'assistant',scopeTrackIds:[session.tracks[1].id]},draft=>{
  draft.tracks[1].patterns[0].notes[0].velocity=.5;
});
```

`transact` 的回调必须来自受信任的本地程序，不能接收或执行模型输出的代码。模型只能提出 JSON；适配层应转换为固定命令。现有 AI 界面尚未接入这个 Store。

## 工程契约

- 时间：`timeline.ppq` 默认 960；所有音符／Pattern／片段／自动化时间使用整数 tick；音频源偏移使用秒。`time.mjs` 当前只处理阶梯速度。
- MIDI 音符：`pitch` 0–127，`velocity/releaseVelocity` 0–1；`startTick/durationTicks`；`articulation`、`lyric`、`phonemes`。`expression` 中音高用音分，pressure/timbre 用 0–1；曲线时间相对于音符起点。
- Pattern 事件：CC、归一化弯音、Bank/Program。能存储不代表当前播放器或 MIDI 导出器已经支持；现有 `src/midi.mjs` 仍只处理 v1 的有限字段。
- 歌声：`track.kind='vocal'`，`instrumentId=null`，另有 `vocal.engineId/voicebankAssetId/language/phonemizerId/phrases`；每个 phrase 引用 Pattern、可选渲染资产和缓存键。当前没有渲染器。
- 音频：`track.kind='audio'`，音频 clip 引用资产、工程位置、源偏移和速率。当前没有音频轨界面或播放器。
- 混音：轨道有 `mix`，总线有相同的电平／声像／发送／效果链。效果器只保存 `processorId/parameters/bypassed`；参数名、单位、支持范围由将来的处理器定义。当前只校验，不处理声音。
- 资产：SHA-256、项目相对位置或外部绝对位置、来源、独立许可和再分发状态。声库目录需将来用有序文件清单计算内容指纹；目前校验只检查哈希字段格式，不扫描文件。
- 包装策略：`getAssetPackagingPlan` 把 `forbidden/unknown` 标成只引用，`allowed` 仅标成可考虑复制；不是文件打包器或许可自动审查器。
- Store 的 `origin='assistant'` 只允许显式列出的轨道变化，禁止修改已锁定轨道和工程全局数据；当前不提供按小节／片段实例限制的细粒度授权。共享 Pattern 在多处放置时，需要后续命令层解释影响范围。
- 任务结果带 revision，但 JobQueue 不负责应用结果。调用方仍须在应用前检查 Store 版本，取消任务后还要按适配器协议停止原生计算。

## 验证

在 `app/` 执行 `npm test` 和 `npm run foundation:check`。后者仅从内置示例生成 `test-output/foundation-example-v2.json` 与检查报告，不读取或改写用户作品。示例 v2 JSON 当前不能由 v0.1.1 桌面版打开。

总路线见 [未来架构与实施路线](../../../docs/未来架构与实施路线.md)。
