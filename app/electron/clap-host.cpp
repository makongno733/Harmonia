// HARMONIA · 跨平台原生 C++ CLAP 1.2 音频插件宿主（macOS ARM64 / Windows x64）
// 严格实现 MIT 协议的 CLAP C ABI（零第三方 SDK 依赖）：
//   - scan [extra_dir...]                         扫描系统与自定义目录中全部 .clap 插件并读取真实元数据
//   - render-fx <bundle> <plugin_id> <in.wav> <out.wav> <state.bin|->    通过真实 CLAP 效果器离线/实时渲染音频
//   - render-inst <bundle> <plugin_id> <notes.json> <out.wav> <state.bin|-> 通过真实 CLAP 合成器渲染 MIDI 音符
//   - open-ui <bundle> <plugin_id> <in_state|-> <out_state> <title>      打开真实原生插件窗口（macOS NSView / Win32 HWND）并回存预设

#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cmath>
#include <string>
#include <vector>
#include <fstream>
#include <sstream>
#include <algorithm>
#include <filesystem>

#if defined(__APPLE__)
  #include <dlfcn.h>
  #include <CoreFoundation/CoreFoundation.h>
  #ifdef __OBJC__
    #import <Cocoa/Cocoa.h>
  #endif
#elif defined(_WIN32)
  #define NOMINMAX
  #include <windows.h>
#else
  #include <dlfcn.h>
#endif

namespace fs = std::filesystem;

// ===================== Minimal Standard CLAP 1.2 C ABI =====================
extern "C" {

typedef struct clap_version { uint32_t major, minor, revision; } clap_version_t;
static const clap_version_t CLAP_VERSION_INIT = { 1, 2, 0 };

typedef uint32_t clap_id;
typedef int64_t clap_beattime;
typedef int64_t clap_sectime;

enum {
  CLAP_EVENT_NOTE_ON = 0,
  CLAP_EVENT_NOTE_OFF = 1,
  CLAP_EVENT_IS_LIVE = 1 << 0
};
enum {
  CLAP_CORE_EVENT_SPACE_ID = 0
};
enum {
  CLAP_PROCESS_ERROR = 0,
  CLAP_PROCESS_CONTINUE = 1,
  CLAP_PROCESS_CONTINUE_IF_NOT_QUIET = 2,
  CLAP_PROCESS_TAIL = 3,
  CLAP_PROCESS_SLEEP = 4
};
enum {
  CLAP_TRANSPORT_HAS_TEMPO = 1 << 0,
  CLAP_TRANSPORT_HAS_BEATS_TIMELINE = 1 << 1,
  CLAP_TRANSPORT_HAS_SECONDS_TIMELINE = 1 << 2,
  CLAP_TRANSPORT_HAS_TIME_SIGNATURE = 1 << 3,
  CLAP_TRANSPORT_IS_PLAYING = 1 << 4
};

typedef struct clap_event_header {
  uint32_t size;
  uint32_t time;
  uint16_t space_id;
  uint16_t type;
  uint32_t flags;
} clap_event_header_t;

typedef struct clap_event_note {
  clap_event_header_t header;
  int32_t note_id;
  int16_t port_index;
  int16_t channel;
  int16_t key;
  double velocity;
} clap_event_note_t;

typedef struct clap_event_transport {
  clap_event_header_t header;
  uint32_t flags;
  clap_beattime song_pos_beats;
  clap_sectime song_pos_seconds;
  double tempo;
  double tempo_inc;
  clap_beattime loop_start_beats;
  clap_beattime loop_end_beats;
  clap_sectime loop_start_seconds;
  clap_sectime loop_end_seconds;
  clap_beattime bar_start;
  int32_t bar_number;
  uint16_t tsig_num;
  uint16_t tsig_denom;
} clap_event_transport_t;

typedef struct clap_input_events {
  void *ctx;
  uint32_t (*size)(const struct clap_input_events *list);
  const clap_event_header_t *(*get)(const struct clap_input_events *list, uint32_t index);
} clap_input_events_t;

typedef struct clap_output_events {
  void *ctx;
  bool (*try_push)(const struct clap_output_events *list, const clap_event_header_t *event);
} clap_output_events_t;

typedef struct clap_audio_buffer {
  float **data32;
  double **data64;
  uint32_t channel_count;
  uint32_t latency;
  uint64_t constant_mask;
} clap_audio_buffer_t;

typedef struct clap_process {
  int64_t steady_time;
  uint32_t frames_count;
  const clap_event_transport_t *transport;
  const clap_audio_buffer_t *audio_inputs;
  clap_audio_buffer_t *audio_outputs;
  uint32_t audio_inputs_count;
  uint32_t audio_outputs_count;
  const clap_input_events_t *in_events;
  const clap_output_events_t *out_events;
} clap_process_t;

typedef struct clap_host {
  clap_version_t clap_version;
  void *host_data;
  const char *name;
  const char *vendor;
  const char *url;
  const char *version;
  const void *(*get_extension)(const struct clap_host *host, const char *extension_id);
  void (*request_restart)(const struct clap_host *host);
  void (*request_process)(const struct clap_host *host);
  void (*request_callback)(const struct clap_host *host);
} clap_host_t;

typedef struct clap_plugin_descriptor {
  clap_version_t clap_version;
  const char *id;
  const char *name;
  const char *vendor;
  const char *url;
  const char *manual_url;
  const char *support_url;
  const char *version;
  const char *description;
  const char *const *features;
} clap_plugin_descriptor_t;

typedef struct clap_plugin {
  const clap_plugin_descriptor_t *desc;
  void *plugin_data;
  bool (*init)(const struct clap_plugin *plugin);
  void (*destroy)(const struct clap_plugin *plugin);
  bool (*activate)(const struct clap_plugin *plugin, double sample_rate, uint32_t min_frames_count, uint32_t max_frames_count);
  void (*deactivate)(const struct clap_plugin *plugin);
  bool (*start_processing)(const struct clap_plugin *plugin);
  void (*stop_processing)(const struct clap_plugin *plugin);
  void (*reset)(const struct clap_plugin *plugin);
  int32_t (*process)(const struct clap_plugin *plugin, const clap_process_t *process);
  const void *(*get_extension)(const struct clap_plugin *plugin, const char *id);
  void (*on_main_thread)(const struct clap_plugin *plugin);
} clap_plugin_t;

typedef struct clap_plugin_factory {
  uint32_t (*get_plugin_count)(const struct clap_plugin_factory *factory);
  const clap_plugin_descriptor_t *(*get_plugin_descriptor)(const struct clap_plugin_factory *factory, uint32_t index);
  const clap_plugin_t *(*create_plugin)(const struct clap_plugin_factory *factory, const clap_host_t *host, const char *plugin_id);
} clap_plugin_factory_t;

typedef struct clap_plugin_entry {
  clap_version_t clap_version;
  bool (*init)(const char *plugin_path);
  void (*deinit)(void);
  const void *(*get_factory)(const char *factory_id);
} clap_plugin_entry_t;

typedef struct clap_istream {
  void *ctx;
  int64_t (*read)(const struct clap_istream *stream, void *buffer, uint64_t size);
} clap_istream_t;

typedef struct clap_ostream {
  void *ctx;
  int64_t (*write)(const struct clap_ostream *stream, const void *buffer, uint64_t size);
} clap_ostream_t;

typedef struct clap_plugin_state {
  bool (*save)(const clap_plugin_t *plugin, const clap_ostream_t *stream);
  bool (*load)(const clap_plugin_t *plugin, const clap_istream_t *stream);
} clap_plugin_state_t;

typedef struct clap_window {
  const char *api;
  union {
    void *cocoa;
    void *win32;
    void *ptr;
  };
} clap_window_t;

typedef struct clap_gui_resize_hints {
  bool can_resize_horizontally;
  bool can_resize_vertically;
  bool preserve_aspect_ratio;
  uint32_t aspect_ratio_width;
  uint32_t aspect_ratio_height;
} clap_gui_resize_hints_t;

typedef struct clap_plugin_gui {
  bool (*is_api_supported)(const clap_plugin_t *plugin, const char *api, bool is_floating);
  bool (*get_preferred_api)(const clap_plugin_t *plugin, const char **api, bool *is_floating);
  bool (*create)(const clap_plugin_t *plugin, const char *api, bool is_floating);
  void (*destroy)(const clap_plugin_t *plugin);
  bool (*set_scale)(const clap_plugin_t *plugin, double scale);
  bool (*get_size)(const clap_plugin_t *plugin, uint32_t *width, uint32_t *height);
  bool (*can_resize)(const clap_plugin_t *plugin);
  bool (*get_resize_hints)(const clap_plugin_t *plugin, clap_gui_resize_hints_t *hints);
  bool (*adjust_size)(const clap_plugin_t *plugin, uint32_t *width, uint32_t *height);
  bool (*set_size)(const clap_plugin_t *plugin, uint32_t width, uint32_t height);
  bool (*set_parent)(const clap_plugin_t *plugin, const clap_window_t *window);
  bool (*set_transient)(const clap_plugin_t *plugin, const clap_window_t *window);
  void (*suggest_title)(const clap_plugin_t *plugin, const char *title);
  bool (*show)(const clap_plugin_t *plugin);
  bool (*hide)(const clap_plugin_t *plugin);
} clap_plugin_gui_t;

typedef struct clap_host_gui {
  void (*resize_hints_changed)(const clap_host_t *host);
  bool (*request_resize)(const clap_host_t *host, uint32_t width, uint32_t height);
  bool (*request_show)(const clap_host_t *host);
  bool (*request_hide)(const clap_host_t *host);
  void (*closed)(const clap_host_t *host, bool was_destroyed);
} clap_host_gui_t;

} // extern "C"

// ===================== Utilities =====================

static std::string jsonEscape(const std::string &s) {
  std::string out;
  out.reserve(s.size() + 8);
  for (unsigned char c : s) {
    switch (c) {
      case '"': out += "\\\""; break;
      case '\\': out += "\\\\"; break;
      case '\b': out += "\\b"; break;
      case '\f': out += "\\f"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      default:
        if (c < 0x20) { char b[8]; std::snprintf(b, sizeof(b), "\\u%04x", c); out += b; }
        else out.push_back((char)c);
    }
  }
  return out;
}

static void printError(const std::string &msg) {
  std::printf("{\"ok\":false,\"error\":\"%s\"}\n", jsonEscape(msg).c_str());
}

struct LoadedModule {
  void *handle = nullptr;
  const clap_plugin_entry_t *entry = nullptr;
  std::string dylibPath;
  bool initialized = false;
  ~LoadedModule() {
    if (initialized && entry && entry->deinit) entry->deinit();
#if defined(_WIN32)
    if (handle) FreeLibrary((HMODULE)handle);
#else
    if (handle) dlclose(handle);
#endif
  }
};

static std::string resolveClapBinaryPath(const std::string &bundlePath) {
#if defined(__APPLE__)
  if (fs::is_directory(bundlePath)) {
    fs::path macosDir = fs::path(bundlePath) / "Contents" / "MacOS";
    if (fs::is_directory(macosDir)) {
      std::string stem = fs::path(bundlePath).stem().string();
      fs::path exact = macosDir / stem;
      if (fs::is_regular_file(exact)) return exact.string();
      for (const auto &ent : fs::directory_iterator(macosDir)) {
        if (ent.is_regular_file()) return ent.path().string();
      }
    }
  }
#endif
  return bundlePath;
}

static bool loadClapModule(const std::string &bundlePath, LoadedModule &mod, std::string &err) {
  mod.dylibPath = resolveClapBinaryPath(bundlePath);
#if defined(_WIN32)
  int wlen = MultiByteToWideChar(CP_UTF8, 0, mod.dylibPath.c_str(), -1, nullptr, 0);
  std::wstring wpath(wlen, L'\0');
  MultiByteToWideChar(CP_UTF8, 0, mod.dylibPath.c_str(), -1, &wpath[0], wlen);
  mod.handle = (void *)LoadLibraryW(wpath.c_str());
  if (!mod.handle) { err = "LoadLibrary failed for " + mod.dylibPath; return false; }
  mod.entry = (const clap_plugin_entry_t *)GetProcAddress((HMODULE)mod.handle, "clap_entry");
#else
  mod.handle = dlopen(mod.dylibPath.c_str(), RTLD_LOCAL | RTLD_NOW);
  if (!mod.handle) {
    const char *e = dlerror();
    err = std::string("dlopen failed: ") + (e ? e : mod.dylibPath);
    return false;
  }
  mod.entry = (const clap_plugin_entry_t *)dlsym(mod.handle, "clap_entry");
#endif
  if (!mod.entry || !mod.entry->init || !mod.entry->get_factory) {
    err = "Missing clap_entry symbol in " + bundlePath;
    return false;
  }
  if (!mod.entry->init(bundlePath.c_str())) {
    err = "clap_entry.init() returned false for " + bundlePath;
    return false;
  }
  mod.initialized = true;
  return true;
}

// Host callbacks
static clap_host_gui_t g_hostGui = {
  [](const clap_host_t *) {},
  [](const clap_host_t *, uint32_t, uint32_t) -> bool { return true; },
  [](const clap_host_t *) -> bool { return true; },
  [](const clap_host_t *) -> bool { return true; },
  [](const clap_host_t *, bool) {}
};

static const void *hostGetExtension(const clap_host_t *, const char *extId) {
  if (extId && std::strcmp(extId, "clap.gui") == 0) return &g_hostGui;
  return nullptr;
}

static clap_host_t makeHost() {
  clap_host_t h{};
  h.clap_version = CLAP_VERSION_INIT;
  h.host_data = nullptr;
  h.name = "HARMONIA";
  h.vendor = "HARMONIA DAW";
  h.url = "https://harmonia.kongnoma279.com";
  h.version = "2.3.0";
  h.get_extension = hostGetExtension;
  h.request_restart = [](const clap_host_t *) {};
  h.request_process = [](const clap_host_t *) {};
  h.request_callback = [](const clap_host_t *) {};
  return h;
}

// WAV I/O (16/24/32f PCM reader + 24-bit stereo WAV writer)
struct WavAudio {
  int sampleRate = 44100;
  int channels = 2;
  std::vector<float> left;
  std::vector<float> right;
};

static bool readWavFile(const std::string &filePath, WavAudio &out, std::string &err) {
  std::ifstream f(filePath, std::ios::binary);
  if (!f) { err = "Cannot open input WAV: " + filePath; return false; }
  std::vector<uint8_t> raw((std::istreambuf_iterator<char>(f)), std::istreambuf_iterator<char>());
  if (raw.size() < 44 || std::memcmp(raw.data(), "RIFF", 4) != 0) {
    err = "Invalid WAV file";
    return false;
  }
  auto u16 = [&](size_t o) -> uint16_t { return raw[o] | (uint16_t(raw[o + 1]) << 8); };
  auto u32 = [&](size_t o) -> uint32_t { return raw[o] | (uint32_t(raw[o + 1]) << 8) | (uint32_t(raw[o + 2]) << 16) | (uint32_t(raw[o + 3]) << 24); };
  uint16_t fmt = 1, ch = 2, bps = 16;
  uint32_t sr = 44100;
  size_t dataOff = 44, dataSz = 0, pos = 12;
  while (pos + 8 <= raw.size()) {
    uint32_t sz = u32(pos + 4);
    if (std::memcmp(&raw[pos], "fmt ", 4) == 0 && pos + 24 <= raw.size()) {
      fmt = u16(pos + 8);
      ch = u16(pos + 10);
      sr = u32(pos + 12);
      bps = u16(pos + 22);
    } else if (std::memcmp(&raw[pos], "data", 4) == 0) {
      dataOff = pos + 8;
      dataSz = std::min<size_t>(sz, raw.size() - dataOff);
      break;
    }
    pos += 8 + sz + (sz & 1);
  }
  if (!ch || !bps || !dataSz) { err = "Empty WAV data"; return false; }
  size_t bytesPerSample = bps / 8;
  size_t frames = dataSz / (ch * bytesPerSample);
  out.sampleRate = (int)sr;
  out.channels = (int)ch;
  out.left.assign(frames, 0.0f);
  out.right.assign(frames, 0.0f);
  auto readOne = [&](size_t off) -> float {
    if (fmt == 3 && bps == 32) {
      float v = 0.0f; std::memcpy(&v, &raw[off], 4); return v;
    }
    if (bps == 24) {
      int32_t v = raw[off] | (int32_t(raw[off + 1]) << 8) | (int32_t(raw[off + 2]) << 16);
      if (v & 0x800000) v |= ~0xffffff;
      return v / 8388608.0f;
    }
    int16_t v = (int16_t)(raw[off] | (raw[off + 1] << 8));
    return v / 32768.0f;
  };
  for (size_t i = 0; i < frames; i++) {
    size_t base = dataOff + i * ch * bytesPerSample;
    float l = readOne(base);
    float r = ch > 1 ? readOne(base + bytesPerSample) : l;
    out.left[i] = l;
    out.right[i] = r;
  }
  return true;
}

static bool writeWavFile24(const std::string &filePath, const WavAudio &audio, float &outPeak) {
  size_t frames = audio.left.size();
  uint32_t dataBytes = (uint32_t)(frames * 2 * 3);
  std::ofstream f(filePath, std::ios::binary);
  if (!f) return false;
  auto w16 = [&](uint16_t v) { char b[2] = { (char)(v & 0xff), (char)((v >> 8) & 0xff) }; f.write(b, 2); };
  auto w32 = [&](uint32_t v) { char b[4] = { (char)(v & 0xff), (char)((v >> 8) & 0xff), (char)((v >> 16) & 0xff), (char)((v >> 24) & 0xff) }; f.write(b, 4); };
  f.write("RIFF", 4); w32(36 + dataBytes); f.write("WAVEfmt ", 8);
  w32(16); w16(1); w16(2); w32((uint32_t)audio.sampleRate);
  w32((uint32_t)(audio.sampleRate * 6)); w16(6); w16(24);
  f.write("data", 4); w32(dataBytes);
  outPeak = 0.0f;
  std::vector<uint8_t> buf(frames * 6);
  for (size_t i = 0; i < frames; i++) {
    float vals[2] = { audio.left[i], audio.right[i] };
    for (int c = 0; c < 2; c++) {
      float s = std::isfinite(vals[c]) ? std::max(-1.0f, std::min(1.0f, vals[c])) : 0.0f;
      if (std::fabs(s) > outPeak) outPeak = std::fabs(s);
      int32_t q = (int32_t)std::lround(s * 8388607.0f);
      q = std::max(-8388608, std::min(8388607, q));
      size_t p = i * 6 + c * 3;
      buf[p] = (uint8_t)(q & 0xff);
      buf[p + 1] = (uint8_t)((q >> 8) & 0xff);
      buf[p + 2] = (uint8_t)((q >> 16) & 0xff);
    }
  }
  f.write((const char *)buf.data(), (std::streamsize)buf.size());
  return f.good();
}

// State stream helpers
struct MemReadCtx { const uint8_t *data; size_t size; size_t pos; };
static int64_t memRead(const clap_istream_t *s, void *buf, uint64_t sz) {
  auto *c = (MemReadCtx *)s->ctx;
  size_t avail = c->size - c->pos;
  size_t take = (size_t)std::min<uint64_t>(sz, avail);
  if (take > 0) { std::memcpy(buf, c->data + c->pos, take); c->pos += take; }
  return (int64_t)take;
}
struct MemWriteCtx { std::vector<uint8_t> out; };
static int64_t memWrite(const clap_ostream_t *s, const void *buf, uint64_t sz) {
  auto *c = (MemWriteCtx *)s->ctx;
  const auto *p = (const uint8_t *)buf;
  c->out.insert(c->out.end(), p, p + sz);
  return (int64_t)sz;
}

static void loadStateIfGiven(const clap_plugin_t *plugin, const std::string &statePath) {
  if (statePath.empty() || statePath == "-") return;
  auto *st = (const clap_plugin_state_t *)plugin->get_extension(plugin, "clap.state");
  if (!st || !st->load) return;
  std::ifstream f(statePath, std::ios::binary);
  if (!f) return;
  std::vector<uint8_t> bytes((std::istreambuf_iterator<char>(f)), std::istreambuf_iterator<char>());
  if (bytes.empty()) return;
  MemReadCtx rctx{ bytes.data(), bytes.size(), 0 };
  clap_istream_t is{ &rctx, memRead };
  st->load(plugin, &is);
}

static bool saveStateToFile(const clap_plugin_t *plugin, const std::string &statePath) {
  if (statePath.empty() || statePath == "-") return false;
  auto *st = (const clap_plugin_state_t *)plugin->get_extension(plugin, "clap.state");
  if (!st || !st->save) return false;
  MemWriteCtx wctx;
  clap_ostream_t os{ &wctx, memWrite };
  if (!st->save(plugin, &os) || wctx.out.empty()) return false;
  std::ofstream f(statePath, std::ios::binary);
  if (!f) return false;
  f.write((const char *)wctx.out.data(), (std::streamsize)wctx.out.size());
  return f.good();
}

// Event list for CLAP process()
struct EventListCtx { std::vector<clap_event_note_t> events; };
static uint32_t evSize(const clap_input_events_t *l) { return (uint32_t)((EventListCtx *)l->ctx)->events.size(); }
static const clap_event_header_t *evGet(const clap_input_events_t *l, uint32_t idx) { return &((EventListCtx *)l->ctx)->events[idx].header; }
static bool evOutPush(const clap_output_events_t *, const clap_event_header_t *) { return true; }

// ===================== Commands =====================

static int cmdScan(const std::vector<std::string> &extraDirs) {
  std::vector<std::string> dirs;
#if defined(__APPLE__)
  dirs.push_back("/Library/Audio/Plug-Ins/CLAP");
  if (const char *home = std::getenv("HOME")) dirs.push_back(std::string(home) + "/Library/Audio/Plug-Ins/CLAP");
#elif defined(_WIN32)
  dirs.push_back("C:\\Program Files\\Common Files\\CLAP");
  if (const char *localApp = std::getenv("LOCALAPPDATA")) dirs.push_back(std::string(localApp) + "\\Programs\\Common\\CLAP");
#else
  dirs.push_back("/usr/lib/clap");
  if (const char *home = std::getenv("HOME")) dirs.push_back(std::string(home) + "/.clap");
#endif
  for (const auto &d : extraDirs) dirs.push_back(d);

  std::printf("{\"ok\":true,\"clapPlugins\":[");
  bool first = true;
  for (const auto &dir : dirs) {
    std::error_code ec;
    if (!fs::exists(dir, ec)) continue;
    for (const auto &ent : fs::directory_iterator(dir, ec)) {
      std::string p = ent.path().string();
      std::string ext = ent.path().extension().string();
      std::transform(ext.begin(), ext.end(), ext.begin(), ::tolower);
      if (ext != ".clap") continue;
      LoadedModule mod;
      std::string err;
      if (!loadClapModule(p, mod, err)) continue;
      auto *factory = (const clap_plugin_factory_t *)mod.entry->get_factory("clap.plugin-factory");
      if (!factory || !factory->get_plugin_count || !factory->get_plugin_descriptor) continue;
      uint32_t n = factory->get_plugin_count(factory);
      for (uint32_t i = 0; i < n; i++) {
        const clap_plugin_descriptor_t *desc = factory->get_plugin_descriptor(factory, i);
        if (!desc || !desc->id) continue;
        std::string cat = "effect";
        if (desc->features) {
          for (int k = 0; desc->features[k]; k++) {
            std::string ft = desc->features[k];
            if (ft == "instrument" || ft == "synthesizer" || ft == "sampler" || ft == "drum-machine") {
              cat = "instrument";
              break;
            }
          }
        }
        if (!first) std::printf(",");
        first = false;
        std::printf(
          "{\"id\":\"clap:%s\",\"clapId\":\"%s\",\"name\":\"%s\",\"manufacturer\":\"%s\",\"version\":\"%s\",\"category\":\"%s\",\"format\":\"CLAP\",\"path\":\"%s\"}",
          jsonEscape(desc->id).c_str(),
          jsonEscape(desc->id).c_str(),
          jsonEscape(desc->name ? desc->name : desc->id).c_str(),
          jsonEscape(desc->vendor ? desc->vendor : "").c_str(),
          jsonEscape(desc->version ? desc->version : "").c_str(),
          cat.c_str(),
          jsonEscape(p).c_str()
        );
      }
    }
  }
  std::printf("]}\n");
  return 0;
}

static int cmdRenderFx(const std::string &bundlePath, const std::string &pluginId, const std::string &inWav, const std::string &outWav, const std::string &statePath) {
  WavAudio wav;
  std::string err;
  if (!readWavFile(inWav, wav, err)) { printError(err); return 1; }
  LoadedModule mod;
  if (!loadClapModule(bundlePath, mod, err)) { printError(err); return 1; }
  auto *factory = (const clap_plugin_factory_t *)mod.entry->get_factory("clap.plugin-factory");
  if (!factory || !factory->create_plugin) { printError("No CLAP plugin factory"); return 1; }
  clap_host_t host = makeHost();
  const clap_plugin_t *plugin = factory->create_plugin(factory, &host, pluginId.c_str());
  if (!plugin) { printError("Failed to create CLAP plugin: " + pluginId); return 1; }
  if (!plugin->init(plugin)) { plugin->destroy(plugin); printError("plugin->init() failed"); return 1; }
  loadStateIfGiven(plugin, statePath);

  const uint32_t blockSize = 512;
  if (!plugin->activate(plugin, (double)wav.sampleRate, 1, blockSize)) {
    plugin->destroy(plugin);
    printError("plugin->activate() failed");
    return 1;
  }
  if (plugin->start_processing) plugin->start_processing(plugin);

  // 追加 1.2 秒混响/延迟尾音
  size_t tailFrames = (size_t)std::round(wav.sampleRate * 1.2);
  size_t totalFrames = wav.left.size() + tailFrames;
  wav.left.resize(totalFrames, 0.0f);
  wav.right.resize(totalFrames, 0.0f);

  WavAudio out;
  out.sampleRate = wav.sampleRate;
  out.channels = 2;
  out.left.assign(totalFrames, 0.0f);
  out.right.assign(totalFrames, 0.0f);

  std::vector<float> inL(blockSize), inR(blockSize), outL(blockSize), outR(blockSize);
  float *inPtrs[2] = { inL.data(), inR.data() };
  float *outPtrs[2] = { outL.data(), outR.data() };
  EventListCtx emptyEv;
  clap_input_events_t inEv{ &emptyEv, evSize, evGet };
  clap_output_events_t outEv{ nullptr, evOutPush };

  clap_event_transport_t tr{};
  tr.header.size = sizeof(tr);
  tr.flags = CLAP_TRANSPORT_HAS_TEMPO | CLAP_TRANSPORT_HAS_TIME_SIGNATURE | CLAP_TRANSPORT_IS_PLAYING;
  tr.tempo = 120.0;
  tr.tsig_num = 4;
  tr.tsig_denom = 4;

  for (size_t pos = 0; pos < totalFrames; pos += blockSize) {
    uint32_t n = (uint32_t)std::min<size_t>(blockSize, totalFrames - pos);
    std::memcpy(inL.data(), wav.left.data() + pos, n * sizeof(float));
    std::memcpy(inR.data(), wav.right.data() + pos, n * sizeof(float));
    std::fill(outL.begin(), outL.begin() + n, 0.0f);
    std::fill(outR.begin(), outR.begin() + n, 0.0f);

    clap_audio_buffer_t inBuf{}; inBuf.data32 = inPtrs; inBuf.channel_count = 2;
    clap_audio_buffer_t outBuf{}; outBuf.data32 = outPtrs; outBuf.channel_count = 2;
    clap_process_t proc{};
    proc.steady_time = (int64_t)pos;
    proc.frames_count = n;
    proc.transport = &tr;
    proc.audio_inputs = &inBuf;
    proc.audio_outputs = &outBuf;
    proc.audio_inputs_count = 1;
    proc.audio_outputs_count = 1;
    proc.in_events = &inEv;
    proc.out_events = &outEv;

    plugin->process(plugin, &proc);
    std::memcpy(out.left.data() + pos, outL.data(), n * sizeof(float));
    std::memcpy(out.right.data() + pos, outR.data(), n * sizeof(float));
  }

  if (plugin->stop_processing) plugin->stop_processing(plugin);
  plugin->deactivate(plugin);
  plugin->destroy(plugin);

  float peak = 0.0f;
  if (!writeWavFile24(outWav, out, peak)) { printError("Failed to write output WAV"); return 1; }
  std::printf("{\"ok\":true,\"sampleRate\":%d,\"frames\":%zu,\"peak\":%.5f}\n", out.sampleRate, totalFrames, peak);
  return 0;
}

// 极简 JSON 音符列表解析（{"bpm":120,"sampleRate":44100,"durationSec":4,"notes":[{"start":0,"duration":1,"pitch":60,"velocity":0.8}]}）
struct MidiNote { double startSec = 0, durSec = 0.5; int pitch = 60; double vel = 0.8; };

static double extractJsonNum(const std::string &src, const std::string &key, double defVal) {
  size_t k = src.find("\"" + key + "\"");
  if (k == std::string::npos) return defVal;
  size_t c = src.find(':', k);
  if (c == std::string::npos) return defVal;
  return std::strtod(src.c_str() + c + 1, nullptr);
}

static void parseNotesSpec(const std::string &path, int &sr, double &bpm, double &totalSec, std::vector<MidiNote> &notes) {
  std::ifstream f(path);
  std::stringstream ss; ss << f.rdbuf();
  std::string s = ss.str();
  sr = (int)std::max(8000.0, std::min(192000.0, extractJsonNum(s, "sampleRate", 44100.0)));
  bpm = std::max(30.0, std::min(300.0, extractJsonNum(s, "bpm", 120.0)));
  totalSec = std::max(0.5, extractJsonNum(s, "durationSec", 4.0));
  double spb = 60.0 / bpm;
  size_t arr = s.find("\"notes\"");
  if (arr == std::string::npos) return;
  size_t pos = s.find('{', arr);
  while (pos != std::string::npos) {
    size_t end = s.find('}', pos);
    if (end == std::string::npos) break;
    std::string obj = s.substr(pos, end - pos + 1);
    MidiNote mn;
    mn.startSec = extractJsonNum(obj, "start", 0.0) * spb;
    mn.durSec = std::max(0.03, extractJsonNum(obj, "duration", 0.5) * spb);
    mn.pitch = std::max(0, std::min(127, (int)std::lround(extractJsonNum(obj, "pitch", 60.0))));
    mn.vel = std::max(0.05, std::min(1.0, extractJsonNum(obj, "velocity", 0.8)));
    notes.push_back(mn);
    totalSec = std::max(totalSec, mn.startSec + mn.durSec + 1.5);
    pos = s.find('{', end + 1);
  }
}

static int cmdRenderInst(const std::string &bundlePath, const std::string &pluginId, const std::string &notesPath, const std::string &outWav, const std::string &statePath) {
  int sr = 44100; double bpm = 120.0, totalSec = 4.0;
  std::vector<MidiNote> notes;
  parseNotesSpec(notesPath, sr, bpm, totalSec, notes);
  LoadedModule mod;
  std::string err;
  if (!loadClapModule(bundlePath, mod, err)) { printError(err); return 1; }
  auto *factory = (const clap_plugin_factory_t *)mod.entry->get_factory("clap.plugin-factory");
  if (!factory || !factory->create_plugin) { printError("No CLAP plugin factory"); return 1; }
  clap_host_t host = makeHost();
  const clap_plugin_t *plugin = factory->create_plugin(factory, &host, pluginId.c_str());
  if (!plugin) { printError("Failed to create CLAP instrument: " + pluginId); return 1; }
  if (!plugin->init(plugin)) { plugin->destroy(plugin); printError("plugin->init() failed"); return 1; }
  loadStateIfGiven(plugin, statePath);

  const uint32_t blockSize = 512;
  if (!plugin->activate(plugin, (double)sr, 1, blockSize)) {
    plugin->destroy(plugin);
    printError("plugin->activate() failed");
    return 1;
  }
  if (plugin->start_processing) plugin->start_processing(plugin);

  struct ScheduledEv { size_t frame; bool on; int pitch; double vel; int32_t id; };
  std::vector<ScheduledEv> timeline;
  int32_t nid = 1;
  for (const auto &mn : notes) {
    size_t fOn = (size_t)std::llround(mn.startSec * sr);
    size_t fOff = (size_t)std::llround((mn.startSec + mn.durSec) * sr);
    timeline.push_back({ fOn, true, mn.pitch, mn.vel, nid });
    timeline.push_back({ fOff, false, mn.pitch, 0.0, nid });
    nid++;
  }
  std::sort(timeline.begin(), timeline.end(), [](const ScheduledEv &a, const ScheduledEv &b) {
    return a.frame != b.frame ? a.frame < b.frame : (!a.on && b.on);
  });

  size_t totalFrames = (size_t)std::llround(totalSec * sr);
  WavAudio out;
  out.sampleRate = sr;
  out.channels = 2;
  out.left.assign(totalFrames, 0.0f);
  out.right.assign(totalFrames, 0.0f);

  std::vector<float> outL(blockSize), outR(blockSize);
  float *outPtrs[2] = { outL.data(), outR.data() };
  clap_output_events_t outEv{ nullptr, evOutPush };
  clap_event_transport_t tr{};
  tr.header.size = sizeof(tr);
  tr.flags = CLAP_TRANSPORT_HAS_TEMPO | CLAP_TRANSPORT_HAS_TIME_SIGNATURE | CLAP_TRANSPORT_IS_PLAYING;
  tr.tempo = bpm;
  tr.tsig_num = 4;
  tr.tsig_denom = 4;

  size_t evIdx = 0;
  for (size_t pos = 0; pos < totalFrames; pos += blockSize) {
    uint32_t n = (uint32_t)std::min<size_t>(blockSize, totalFrames - pos);
    EventListCtx blockEv;
    while (evIdx < timeline.size() && timeline[evIdx].frame < pos + n) {
      const auto &se = timeline[evIdx++];
      clap_event_note_t ev{};
      ev.header.size = sizeof(ev);
      ev.header.time = (uint32_t)(se.frame - pos);
      ev.header.space_id = CLAP_CORE_EVENT_SPACE_ID;
      ev.header.type = se.on ? CLAP_EVENT_NOTE_ON : CLAP_EVENT_NOTE_OFF;
      ev.note_id = se.id;
      ev.port_index = 0;
      ev.channel = 0;
      ev.key = (int16_t)se.pitch;
      ev.velocity = se.vel;
      blockEv.events.push_back(ev);
    }
    clap_input_events_t inEv{ &blockEv, evSize, evGet };
    std::fill(outL.begin(), outL.begin() + n, 0.0f);
    std::fill(outR.begin(), outR.begin() + n, 0.0f);
    clap_audio_buffer_t outBuf{}; outBuf.data32 = outPtrs; outBuf.channel_count = 2;
    clap_process_t proc{};
    proc.steady_time = (int64_t)pos;
    proc.frames_count = n;
    proc.transport = &tr;
    proc.audio_outputs = &outBuf;
    proc.audio_outputs_count = 1;
    proc.in_events = &inEv;
    proc.out_events = &outEv;
    plugin->process(plugin, &proc);
    std::memcpy(out.left.data() + pos, outL.data(), n * sizeof(float));
    std::memcpy(out.right.data() + pos, outR.data(), n * sizeof(float));
  }

  if (plugin->stop_processing) plugin->stop_processing(plugin);
  plugin->deactivate(plugin);
  plugin->destroy(plugin);

  float peak = 0.0f;
  if (!writeWavFile24(outWav, out, peak)) { printError("Failed to write output WAV"); return 1; }
  std::printf("{\"ok\":true,\"sampleRate\":%d,\"frames\":%zu,\"peak\":%.5f}\n", sr, totalFrames, peak);
  return 0;
}

#if defined(__APPLE__) && defined(__OBJC__)
@interface HarmoniaClapWinDelegate : NSObject <NSWindowDelegate>
@end
@implementation HarmoniaClapWinDelegate
- (void)windowWillClose:(NSNotification *)notification {
  (void)notification;
  [NSApp stop:nil];
}
@end
#endif

static int cmdOpenUi(const std::string &bundlePath, const std::string &pluginId, const std::string &inState, const std::string &outState, const std::string &title) {
  LoadedModule mod;
  std::string err;
  if (!loadClapModule(bundlePath, mod, err)) { printError(err); return 1; }
  auto *factory = (const clap_plugin_factory_t *)mod.entry->get_factory("clap.plugin-factory");
  if (!factory || !factory->create_plugin) { printError("No CLAP plugin factory"); return 1; }
  clap_host_t host = makeHost();
  const clap_plugin_t *plugin = factory->create_plugin(factory, &host, pluginId.c_str());
  if (!plugin || !plugin->init(plugin)) { if (plugin) plugin->destroy(plugin); printError("CLAP plugin init failed"); return 1; }
  loadStateIfGiven(plugin, inState);
  auto *gui = (const clap_plugin_gui_t *)plugin->get_extension(plugin, "clap.gui");
  if (!gui) {
    bool saved = saveStateToFile(plugin, outState);
    plugin->destroy(plugin);
    std::printf("{\"ok\":true,\"stateSaved\":%s,\"note\":\"no-gui-extension\"}\n", saved ? "true" : "false");
    return 0;
  }

#if defined(__APPLE__) && defined(__OBJC__)
  @autoreleasepool {
    [NSApplication sharedApplication];
    [NSApp setActivationPolicy:NSApplicationActivationPolicyRegular];
    if (!gui->is_api_supported(plugin, "cocoa", false) || !gui->create(plugin, "cocoa", false)) {
      plugin->destroy(plugin);
      printError("CLAP plugin does not support Cocoa GUI");
      return 1;
    }
    uint32_t w = 900, h = 580;
    gui->get_size(plugin, &w, &h);
    if (w < 200) w = 900;
    if (h < 160) h = 580;
    NSRect rect = NSMakeRect(160, 140, w, h);
    NSWindow *win = [[NSWindow alloc] initWithContentRect:rect
                                                styleMask:(NSWindowStyleMaskTitled | NSWindowStyleMaskClosable | NSWindowStyleMaskMiniaturizable | NSWindowStyleMaskResizable)
                                                  backing:NSBackingStoreBuffered
                                                    defer:NO];
    [win setTitle:[NSString stringWithUTF8String:title.c_str()]];
    HarmoniaClapWinDelegate *del = [[HarmoniaClapWinDelegate alloc] init];
    [win setDelegate:del];
    clap_window_t cw{};
    cw.api = "cocoa";
    cw.cocoa = (__bridge void *)[win contentView];
    gui->set_parent(plugin, &cw);
    gui->show(plugin);
    [win makeKeyAndOrderFront:nil];
    [NSApp activateIgnoringOtherApps:YES];
    [NSApp run];
    gui->hide(plugin);
    gui->destroy(plugin);
  }
  bool saved = saveStateToFile(plugin, outState);
  plugin->destroy(plugin);
  std::printf("{\"ok\":true,\"stateSaved\":%s}\n", saved ? "true" : "false");
  return 0;
#elif defined(_WIN32)
  if (!gui->is_api_supported(plugin, "win32", false) || !gui->create(plugin, "win32", false)) {
    plugin->destroy(plugin);
    printError("CLAP plugin does not support Win32 GUI");
    return 1;
  }
  uint32_t w = 900, h = 580;
  gui->get_size(plugin, &w, &h);
  WNDCLASSA wc{};
  wc.lpfnWndProc = [](HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) -> LRESULT {
    if (msg == WM_CLOSE) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(hwnd, msg, wp, lp);
  };
  wc.hInstance = GetModuleHandleA(nullptr);
  wc.lpszClassName = "HarmoniaClapGuiWnd";
  RegisterClassA(&wc);
  HWND hwnd = CreateWindowExA(0, wc.lpszClassName, title.c_str(), WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                              CW_USEDEFAULT, CW_USEDEFAULT, (int)w + 16, (int)h + 39, nullptr, nullptr, wc.hInstance, nullptr);
  clap_window_t cw{}; cw.api = "win32"; cw.win32 = (void *)hwnd;
  gui->set_parent(plugin, &cw);
  gui->show(plugin);
  MSG msg{};
  while (GetMessageA(&msg, nullptr, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
  gui->hide(plugin);
  gui->destroy(plugin);
  DestroyWindow(hwnd);
  bool saved = saveStateToFile(plugin, outState);
  plugin->destroy(plugin);
  std::printf("{\"ok\":true,\"stateSaved\":%s}\n", saved ? "true" : "false");
  return 0;
#else
  plugin->destroy(plugin);
  printError("GUI hosting supported on macOS and Windows");
  return 1;
#endif
}

int main(int argc, char **argv) {
  if (argc < 2) { printError("Usage: harmonia-clap-host <scan|render-fx|render-inst|open-ui> ..."); return 1; }
  std::string cmd = argv[1];
  if (cmd == "scan") {
    std::vector<std::string> extra;
    for (int i = 2; i < argc; i++) extra.push_back(argv[i]);
    return cmdScan(extra);
  }
  if (cmd == "render-fx" && argc >= 7) return cmdRenderFx(argv[2], argv[3], argv[4], argv[5], argv[6]);
  if (cmd == "render-inst" && argc >= 7) return cmdRenderInst(argv[2], argv[3], argv[4], argv[5], argv[6]);
  if (cmd == "open-ui" && argc >= 7) return cmdOpenUi(argv[2], argv[3], argv[4], argv[5], argv[6]);
  printError("Invalid arguments for command: " + cmd);
  return 1;
}
