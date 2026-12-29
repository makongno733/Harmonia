// HARMONIA · macOS Native Audio Unit (AUv2 / AUv3) Host Helper
// Uses official Apple AVFoundation, AudioToolbox, AudioUnit, CoreAudioKit & AppKit APIs.
// Subcommands:
//   scan
//   render-fx <type4cc> <sub4cc> <mfr4cc> <inWav> <outWav> [statePlistPath]
//   render-inst <type4cc> <sub4cc> <mfr4cc> <notesJson> <outWav> [statePlistPath]
//   open-ui <type4cc> <sub4cc> <mfr4cc> [stateInPlist] [stateOutPlist] [windowTitle]

#import <Foundation/Foundation.h>
#import <AppKit/AppKit.h>
#import <AVFoundation/AVFoundation.h>
#import <AudioToolbox/AudioToolbox.h>
#import <AudioUnit/AUCocoaUIView.h>
#import <CoreAudioKit/CoreAudioKit.h>

static OSType parseFourCC(NSString *s) {
    NSData *d = [s dataUsingEncoding:NSMacOSRomanStringEncoding];
    if (!d || d.length < 4) return 0;
    const uint8_t *b = d.bytes;
    return ((OSType)b[0] << 24) | ((OSType)b[1] << 16) | ((OSType)b[2] << 8) | ((OSType)b[3]);
}

static NSString *formatFourCC(OSType code) {
    uint8_t b[4] = {
        (uint8_t)((code >> 24) & 0xff),
        (uint8_t)((code >> 16) & 0xff),
        (uint8_t)((code >> 8) & 0xff),
        (uint8_t)(code & 0xff)
    };
    NSString *s = [[NSString alloc] initWithBytes:b length:4 encoding:NSMacOSRomanStringEncoding];
    return s ?: @"????";
}

static void printJSON(NSDictionary *obj) {
    NSData *data = [NSJSONSerialization dataWithJSONObject:obj options:0 error:nil];
    if (data) {
        NSString *str = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
        fprintf(stdout, "%s\n", [str UTF8String]);
        fflush(stdout);
    }
}

static void loadStateIfPresent(AUAudioUnit *au, NSString *statePath) {
    if (!statePath || statePath.length == 0 || [statePath isEqualToString:@"-"]) return;
    if (![[NSFileManager defaultManager] fileExistsAtPath:statePath]) return;
    NSData *data = [NSData dataWithContentsOfFile:statePath];
    if (!data || data.length == 0) return;
    NSError *err = nil;
    id plist = [NSPropertyListSerialization propertyListWithData:data options:NSPropertyListImmutable format:NULL error:&err];
    if ([plist isKindOfClass:[NSDictionary class]]) {
        au.fullState = (NSDictionary<NSString *, id> *)plist;
    }
}

static BOOL saveStateToPath(AUAudioUnit *au, NSString *statePath) {
    if (!statePath || statePath.length == 0 || [statePath isEqualToString:@"-"]) return NO;
    NSDictionary *st = au.fullState;
    if (!st) return NO;
    NSError *err = nil;
    NSData *data = [NSPropertyListSerialization dataWithPropertyList:st format:NSPropertyListBinaryFormat_v1_0 options:0 error:&err];
    if (!data) return NO;
    return [data writeToFile:statePath atomically:YES];
}

static int runScan(void) {
    AVAudioUnitComponentManager *mgr = [AVAudioUnitComponentManager sharedAudioUnitComponentManager];
    NSArray<AVAudioUnitComponent *> *comps = [mgr componentsPassingTest:^BOOL(AVAudioUnitComponent *c, BOOL *stop) {
        OSType t = c.audioComponentDescription.componentType;
        return t == kAudioUnitType_MusicDevice || t == kAudioUnitType_Effect || t == kAudioUnitType_MusicEffect;
    }];

    NSMutableArray *list = [NSMutableArray array];
    for (AVAudioUnitComponent *c in comps) {
        AudioComponentDescription d = c.audioComponentDescription;
        NSString *typeStr = formatFourCC(d.componentType);
        NSString *subStr = formatFourCC(d.componentSubType);
        NSString *mfrStr = formatFourCC(d.componentManufacturer);
        NSString *name = c.name ?: @"Audio Unit";
        NSString *mfr = c.manufacturerName ?: @"Unknown";
        BOOL isApple = [mfrStr isEqualToString:@"appl"] || [mfr isEqualToString:@"Apple"];
        NSString *cat = (d.componentType == kAudioUnitType_MusicDevice) ? @"instrument" : @"effect";
        NSString *low = [[NSString stringWithFormat:@"%@ %@", name, mfr] lowercaseString];
        if ([low containsString:@"vocaloid"] || [low containsString:@"synthesizer v"] || [low containsString:@"synthv"] || [low containsString:@"cevio"] || [low containsString:@"utau"] || [low containsString:@"ace studio"]) {
            cat = @"vocal";
        }
        [list addObject:@{
            @"id": [NSString stringWithFormat:@"%@:%@:%@", typeStr, subStr, mfrStr],
            @"name": name,
            @"manufacturer": mfr,
            @"type": typeStr,
            @"subtype": subStr,
            @"mfrCode": mfrStr,
            @"category": cat,
            @"version": c.versionString ?: @"",
            @"isApple": @(isApple),
            @"format": @"AU"
        }];
    }
    [list sortUsingComparator:^NSComparisonResult(NSDictionary *a, NSDictionary *b) {
        BOOL aApple = [a[@"isApple"] boolValue];
        BOOL bApple = [b[@"isApple"] boolValue];
        if (aApple != bApple) return aApple ? NSOrderedDescending : NSOrderedAscending;
        BOOL aVoc = [a[@"category"] isEqualToString:@"vocal"];
        BOOL bVoc = [b[@"category"] isEqualToString:@"vocal"];
        if (aVoc != bVoc) return aVoc ? NSOrderedAscending : NSOrderedDescending;
        return [a[@"name"] localizedCaseInsensitiveCompare:b[@"name"]];
    }];
    printJSON(@{ @"ok": @YES, @"audioUnits": list });
    return 0;
}

static BOOL writeStereoPCMToWav(NSString *outPath, double sampleRate, const float *left, const float *right, NSUInteger frames) {
    uint32_t sr = (uint32_t)llround(sampleRate);
    uint16_t ch = 2;
    uint16_t bits = 16;
    uint32_t dataBytes = (uint32_t)(frames * ch * (bits / 8));
    uint32_t riffSize = 36 + dataBytes;
    NSMutableData *wav = [NSMutableData dataWithCapacity:44 + dataBytes];
    [wav appendBytes:"RIFF" length:4];
    [wav appendBytes:&riffSize length:4];
    [wav appendBytes:"WAVEfmt " length:8];
    uint32_t fmtSize = 16;
    uint16_t audioFmt = 1;
    uint32_t byteRate = sr * ch * (bits / 8);
    uint16_t blockAlign = ch * (bits / 8);
    [wav appendBytes:&fmtSize length:4];
    [wav appendBytes:&audioFmt length:2];
    [wav appendBytes:&ch length:2];
    [wav appendBytes:&sr length:4];
    [wav appendBytes:&byteRate length:4];
    [wav appendBytes:&blockAlign length:2];
    [wav appendBytes:&bits length:2];
    [wav appendBytes:"data" length:4];
    [wav appendBytes:&dataBytes length:4];

    int16_t *pcm = malloc(dataBytes);
    if (!pcm) return NO;
    for (NSUInteger i = 0; i < frames; i++) {
        float l = left[i];
        float r = right ? right[i] : l;
        if (!isfinite(l)) l = 0.0f;
        if (!isfinite(r)) r = 0.0f;
        if (l > 1.0f) l = 1.0f; else if (l < -1.0f) l = -1.0f;
        if (r > 1.0f) r = 1.0f; else if (r < -1.0f) r = -1.0f;
        pcm[i * 2] = (int16_t)lrintf(l * 32767.0f);
        pcm[i * 2 + 1] = (int16_t)lrintf(r * 32767.0f);
    }
    [wav appendBytes:pcm length:dataBytes];
    free(pcm);
    return [wav writeToFile:outPath atomically:YES];
}

static int runRenderFx(NSString *typeStr, NSString *subStr, NSString *mfrStr, NSString *inPath, NSString *outPath, NSString *statePath) {
    NSError *err = nil;
    AVAudioFile *inFile = [[AVAudioFile alloc] initForReading:[NSURL fileURLWithPath:inPath] error:&err];
    if (!inFile || err) {
        printJSON(@{ @"ok": @NO, @"error": err.localizedDescription ?: @"无法读取输入 WAV 文件" });
        return 1;
    }
    double sr = inFile.processingFormat.sampleRate > 0 ? inFile.processingFormat.sampleRate : 44100.0;
    AVAudioFormat *stereoFmt = [[AVAudioFormat alloc] initStandardFormatWithSampleRate:sr channels:2];
    AVAudioFrameCount inFrames = (AVAudioFrameCount)inFile.length;
    AVAudioPCMBuffer *srcBuf = [[AVAudioPCMBuffer alloc] initWithPCMFormat:inFile.processingFormat frameCapacity:inFrames];
    if (![inFile readIntoBuffer:srcBuf error:&err]) {
        printJSON(@{ @"ok": @NO, @"error": err.localizedDescription ?: @"读取音频缓冲失败" });
        return 1;
    }
    AVAudioPCMBuffer *stereoIn = [[AVAudioPCMBuffer alloc] initWithPCMFormat:stereoFmt frameCapacity:inFrames];
    stereoIn.frameLength = srcBuf.frameLength;
    if (srcBuf.format.channelCount >= 2) {
        memcpy(stereoIn.floatChannelData[0], srcBuf.floatChannelData[0], srcBuf.frameLength * sizeof(float));
        memcpy(stereoIn.floatChannelData[1], srcBuf.floatChannelData[1], srcBuf.frameLength * sizeof(float));
    } else if (srcBuf.format.channelCount == 1) {
        memcpy(stereoIn.floatChannelData[0], srcBuf.floatChannelData[0], srcBuf.frameLength * sizeof(float));
        memcpy(stereoIn.floatChannelData[1], srcBuf.floatChannelData[0], srcBuf.frameLength * sizeof(float));
    }

    AudioComponentDescription desc = { parseFourCC(typeStr), parseFourCC(subStr), parseFourCC(mfrStr), 0, 0 };
    __block BOOL done = NO;
    __block int exitCode = 0;

    [AVAudioUnit instantiateWithComponentDescription:desc options:0 completionHandler:^(AVAudioUnit *unit, NSError *instErr) {
        if (!unit || instErr) {
            printJSON(@{ @"ok": @NO, @"error": instErr.localizedDescription ?: @"无法加载 Audio Unit 效果插件" });
            exitCode = 1;
            done = YES;
            return;
        }
        AVAudioEngine *engine = [[AVAudioEngine alloc] init];
        AVAudioPlayerNode *player = [[AVAudioPlayerNode alloc] init];
        [engine attachNode:player];
        [engine attachNode:unit];
        [engine connect:player to:unit format:stereoFmt];
        [engine connect:unit to:engine.mainMixerNode format:stereoFmt];

        loadStateIfPresent(unit.AUAudioUnit, statePath);

        NSError *e = nil;
        AVAudioFrameCount block = 512;
        if (![engine enableManualRenderingMode:AVAudioEngineManualRenderingModeOffline format:stereoFmt maximumFrameCount:block error:&e] ||
            ![engine startAndReturnError:&e]) {
            printJSON(@{ @"ok": @NO, @"error": e.localizedDescription ?: @"启动离线 AU 渲染引擎失败" });
            exitCode = 1;
            done = YES;
            return;
        }

        [player scheduleBuffer:stereoIn atTime:nil options:0 completionHandler:nil];
        [player play];

        NSUInteger tailFrames = (NSUInteger)(sr * 1.2);
        NSUInteger totalFrames = srcBuf.frameLength + tailFrames;
        float *outL = calloc(totalFrames, sizeof(float));
        float *outR = calloc(totalFrames, sizeof(float));
        AVAudioPCMBuffer *renderBuf = [[AVAudioPCMBuffer alloc] initWithPCMFormat:stereoFmt frameCapacity:block];
        NSUInteger pos = 0;
        float peak = 0;
        BOOL renderFailed = NO;
        NSString *renderErrMsg = nil;
        while (pos < totalFrames) {
            AVAudioFrameCount n = (AVAudioFrameCount)MIN((NSUInteger)block, totalFrames - pos);
            e = nil;
            AVAudioEngineManualRenderingStatus status = [engine renderOffline:n toBuffer:renderBuf error:&e];
            if (status == AVAudioEngineManualRenderingStatusError) {
                renderFailed = YES;
                renderErrMsg = e.localizedDescription ?: @"AU 效果离线渲染中断";
                break;
            }
            if (status == AVAudioEngineManualRenderingStatusSuccess) {
                NSUInteger got = MIN(renderBuf.frameLength, totalFrames - pos);
                if (got == 0) break;
                memcpy(outL + pos, renderBuf.floatChannelData[0], got * sizeof(float));
                memcpy(outR + pos, renderBuf.floatChannelData[1], got * sizeof(float));
                for (NSUInteger i = 0; i < got; i++) {
                    float a = isfinite(outL[pos + i]) ? fabsf(outL[pos + i]) : 0.0f;
                    float b = isfinite(outR[pos + i]) ? fabsf(outR[pos + i]) : 0.0f;
                    if (a > peak) peak = a;
                    if (b > peak) peak = b;
                }
                pos += got;
            } else {
                pos += n;
            }
        }
        [engine stop];

        if (renderFailed) {
            free(outL);
            free(outR);
            printJSON(@{ @"ok": @NO, @"error": renderErrMsg ?: @"AU 效果离线渲染失败" });
            exitCode = 1;
            done = YES;
            return;
        }
        BOOL wrote = writeStereoPCMToWav(outPath, sr, outL, outR, totalFrames);
        free(outL);
        free(outR);
        if (!wrote) {
            printJSON(@{ @"ok": @NO, @"error": @"写入输出 WAV 文件失败" });
            exitCode = 1;
        } else {
            printJSON(@{ @"ok": @YES, @"outPath": outPath, @"frames": @(totalFrames), @"sampleRate": @(sr), @"peak": @(peak) });
        }
        done = YES;
    }];

    NSDate *deadline = [NSDate dateWithTimeIntervalSinceNow:60.0];
    while (!done && [deadline timeIntervalSinceNow] > 0) {
        [[NSRunLoop mainRunLoop] runMode:NSDefaultRunLoopMode beforeDate:[NSDate dateWithTimeIntervalSinceNow:0.02]];
    }
    if (!done) {
        printJSON(@{ @"ok": @NO, @"error": @"AU 效果渲染超时" });
        return 1;
    }
    return exitCode;
}

static int runRenderInst(NSString *typeStr, NSString *subStr, NSString *mfrStr, NSString *notesJsonPath, NSString *outPath, NSString *statePath) {
    NSData *jData = [NSData dataWithContentsOfFile:notesJsonPath];
    if (!jData) {
        printJSON(@{ @"ok": @NO, @"error": @"无法读取音符 JSON 文件" });
        return 1;
    }
    NSError *jErr = nil;
    NSDictionary *spec = [NSJSONSerialization JSONObjectWithData:jData options:0 error:&jErr];
    if (![spec isKindOfClass:[NSDictionary class]]) {
        printJSON(@{ @"ok": @NO, @"error": jErr.localizedDescription ?: @"音符 JSON 格式无效" });
        return 1;
    }

    double bpm = [spec[@"bpm"] doubleValue]; if (bpm < 30 || bpm > 300) bpm = 120.0;
    double sr = [spec[@"sampleRate"] doubleValue]; if (sr < 22050 || sr > 192000) sr = 44100.0;
    double durSec = [spec[@"durationSeconds"] doubleValue]; if (durSec < 0.25) durSec = 4.0;
    if (durSec > 180.0) durSec = 180.0;
    NSArray *rawNotes = [spec[@"notes"] isKindOfClass:[NSArray class]] ? spec[@"notes"] : @[];

    // Build sorted MIDI note-on / note-off schedule in sample frames
    NSMutableArray<NSDictionary *> *events = [NSMutableArray array];
    for (NSDictionary *n in rawNotes) {
        double startSec = MAX(0.0, [n[@"startSec"] doubleValue]);
        double lengthSec = MAX(0.03, [n[@"durationSec"] doubleValue]);
        int pitch = MIN(127, MAX(0, [n[@"pitch"] intValue]));
        id velObj = n[@"velocity"];
        int vel = 100;
        if (velObj && velObj != [NSNull null]) {
            double rawVel = [velObj doubleValue];
            vel = rawVel > 1.0 ? MIN(127, MAX(1, (int)llround(rawVel))) : MIN(127, MAX(1, (int)llround(rawVel * 127.0)));
        }
        NSUInteger onFrame = (NSUInteger)llround(startSec * sr);
        NSUInteger offFrame = (NSUInteger)llround((startSec + lengthSec) * sr);
        [events addObject:@{ @"frame": @(onFrame), @"on": @YES, @"pitch": @(pitch), @"vel": @(vel) }];
        [events addObject:@{ @"frame": @(offFrame), @"on": @NO, @"pitch": @(pitch), @"vel": @0 }];
    }
    [events sortUsingComparator:^NSComparisonResult(NSDictionary *a, NSDictionary *b) {
        NSUInteger fa = [a[@"frame"] unsignedIntegerValue];
        NSUInteger fb = [b[@"frame"] unsignedIntegerValue];
        if (fa != fb) return fa < fb ? NSOrderedAscending : NSOrderedDescending;
        // Note-off before note-on at same timestamp
        BOOL aOn = [a[@"on"] boolValue];
        BOOL bOn = [b[@"on"] boolValue];
        if (aOn != bOn) return aOn ? NSOrderedDescending : NSOrderedAscending;
        return NSOrderedSame;
    }];

    AudioComponentDescription desc = { parseFourCC(typeStr), parseFourCC(subStr), parseFourCC(mfrStr), 0, 0 };
    __block BOOL done = NO;
    __block int exitCode = 0;

    [AVAudioUnit instantiateWithComponentDescription:desc options:0 completionHandler:^(AVAudioUnit *unit, NSError *instErr) {
        if (!unit || instErr || ![unit isKindOfClass:[AVAudioUnitMIDIInstrument class]]) {
            printJSON(@{ @"ok": @NO, @"error": instErr.localizedDescription ?: @"无法加载 Audio Unit 乐器插件" });
            exitCode = 1;
            done = YES;
            return;
        }
        AVAudioUnitMIDIInstrument *inst = (AVAudioUnitMIDIInstrument *)unit;
        AVAudioEngine *engine = [[AVAudioEngine alloc] init];
        [engine attachNode:inst];
        AVAudioFormat *stereoFmt = [[AVAudioFormat alloc] initStandardFormatWithSampleRate:sr channels:2];
        [engine connect:inst to:engine.mainMixerNode format:stereoFmt];

        loadStateIfPresent(inst.AUAudioUnit, statePath);

        __block double curSample = 0.0;
        inst.AUAudioUnit.musicalContextBlock = ^BOOL(double *currentTempo, double *tsNum, NSInteger *tsDen, double *currentBeat, NSInteger *sampleOffset, double *downbeat) {
            if (currentTempo) *currentTempo = bpm;
            if (tsNum) *tsNum = 4.0;
            if (tsDen) *tsDen = 4;
            double beat = (curSample / sr) * (bpm / 60.0);
            if (currentBeat) *currentBeat = beat;
            if (sampleOffset) *sampleOffset = 0;
            if (downbeat) *downbeat = floor(beat / 4.0) * 4.0;
            return YES;
        };
        inst.AUAudioUnit.transportStateBlock = ^BOOL(AUHostTransportStateFlags *flags, double *samplePos, double *cycStart, double *cycEnd) {
            if (flags) *flags = AUHostTransportStateMoving;
            if (samplePos) *samplePos = curSample;
            if (cycStart) *cycStart = 0.0;
            if (cycEnd) *cycEnd = (durSec * bpm) / 60.0;
            return YES;
        };

        NSError *e = nil;
        AVAudioFrameCount block = 128;
        if (![engine enableManualRenderingMode:AVAudioEngineManualRenderingModeOffline format:stereoFmt maximumFrameCount:block error:&e] ||
            ![engine startAndReturnError:&e]) {
            printJSON(@{ @"ok": @NO, @"error": e.localizedDescription ?: @"启动离线 AU 乐器渲染引擎失败" });
            exitCode = 1;
            done = YES;
            return;
        }

        NSUInteger totalFrames = (NSUInteger)llround((durSec + 1.2) * sr);
        float *outL = calloc(totalFrames, sizeof(float));
        float *outR = calloc(totalFrames, sizeof(float));
        AVAudioPCMBuffer *renderBuf = [[AVAudioPCMBuffer alloc] initWithPCMFormat:stereoFmt frameCapacity:block];
        NSUInteger pos = 0;
        NSUInteger evIdx = 0;
        float peak = 0;
        BOOL renderFailed = NO;
        NSString *renderErrMsg = nil;
        while (pos < totalFrames) {
            AVAudioFrameCount n = (AVAudioFrameCount)MIN((NSUInteger)block, totalFrames - pos);
            while (evIdx < events.count) {
                NSDictionary *ev = events[evIdx];
                NSUInteger f = [ev[@"frame"] unsignedIntegerValue];
                if (f >= pos + n) break;
                uint8_t p = (uint8_t)[ev[@"pitch"] unsignedIntValue];
                uint8_t v = (uint8_t)[ev[@"vel"] unsignedIntValue];
                if ([ev[@"on"] boolValue]) [inst startNote:p withVelocity:v onChannel:0];
                else [inst stopNote:p onChannel:0];
                evIdx++;
            }
            e = nil;
            AVAudioEngineManualRenderingStatus status = [engine renderOffline:n toBuffer:renderBuf error:&e];
            if (status == AVAudioEngineManualRenderingStatusError) {
                renderFailed = YES;
                renderErrMsg = e.localizedDescription ?: @"AU 乐器离线渲染中断";
                break;
            }
            if (status == AVAudioEngineManualRenderingStatusSuccess) {
                NSUInteger got = MIN(renderBuf.frameLength, totalFrames - pos);
                if (got == 0) break;
                memcpy(outL + pos, renderBuf.floatChannelData[0], got * sizeof(float));
                memcpy(outR + pos, renderBuf.floatChannelData[1], got * sizeof(float));
                for (NSUInteger i = 0; i < got; i++) {
                    float a = isfinite(outL[pos + i]) ? fabsf(outL[pos + i]) : 0.0f;
                    float b = isfinite(outR[pos + i]) ? fabsf(outR[pos + i]) : 0.0f;
                    if (a > peak) peak = a;
                    if (b > peak) peak = b;
                }
                pos += got;
            } else {
                pos += n;
            }
            curSample = (double)pos;
        }
        [engine stop];

        if (renderFailed) {
            free(outL);
            free(outR);
            printJSON(@{ @"ok": @NO, @"error": renderErrMsg ?: @"AU 乐器离线渲染失败" });
            exitCode = 1;
            done = YES;
            return;
        }
        BOOL wrote = writeStereoPCMToWav(outPath, sr, outL, outR, totalFrames);
        free(outL);
        free(outR);
        if (!wrote) {
            printJSON(@{ @"ok": @NO, @"error": @"写入乐器 WAV 失败" });
            exitCode = 1;
        } else {
            printJSON(@{ @"ok": @YES, @"outPath": outPath, @"frames": @(totalFrames), @"sampleRate": @(sr), @"peak": @(peak) });
        }
        done = YES;
    }];

    NSDate *deadline = [NSDate dateWithTimeIntervalSinceNow:90.0];
    while (!done && [deadline timeIntervalSinceNow] > 0) {
        [[NSRunLoop mainRunLoop] runMode:NSDefaultRunLoopMode beforeDate:[NSDate dateWithTimeIntervalSinceNow:0.02]];
    }
    if (!done) {
        printJSON(@{ @"ok": @NO, @"error": @"AU 乐器渲染超时" });
        return 1;
    }
    return exitCode;
}

@interface HarmoniaPluginWindowDelegate : NSObject <NSApplicationDelegate, NSWindowDelegate>
@property (nonatomic, strong) AVAudioEngine *engine;
@property (nonatomic, strong) AVAudioUnit *unit;
@property (nonatomic, strong) AVAudioPlayerNode *fxPlayer;
@property (nonatomic, strong) AVAudioFormat *fxFormat;
@property (nonatomic, strong) NSWindow *window;
@property (nonatomic, copy) NSString *typeStr;
@property (nonatomic, copy) NSString *subStr;
@property (nonatomic, copy) NSString *mfrStr;
@property (nonatomic, copy) NSString *stateInPath;
@property (nonatomic, copy) NSString *stateOutPath;
@property (nonatomic, copy) NSString *windowTitle;
@property (nonatomic, assign) BOOL saved;
@end

@implementation HarmoniaPluginWindowDelegate

- (void)onSaveAndSync:(id)sender {
    if (self.unit) {
        self.saved = saveStateToPath(self.unit.AUAudioUnit, self.stateOutPath);
    }
    [self.window close];
}

- (void)onTestNote:(id)sender {
    if ([self.unit isKindOfClass:[AVAudioUnitMIDIInstrument class]]) {
        AVAudioUnitMIDIInstrument *inst = (AVAudioUnitMIDIInstrument *)self.unit;
        NSArray<NSNumber *> *chord = @[ @60, @64, @67 ];
        for (NSNumber *n in chord) [inst startNote:(uint8_t)n.unsignedIntValue withVelocity:96 onChannel:0];
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.85 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
            for (NSNumber *n in chord) [inst stopNote:(uint8_t)n.unsignedIntValue onChannel:0];
        });
    }
}

- (void)onTestFxLoop:(id)sender {
    if (!self.fxPlayer || !self.fxFormat) return;
    double sr = self.fxFormat.sampleRate > 0 ? self.fxFormat.sampleRate : 44100.0;
    AVAudioFrameCount frames = (AVAudioFrameCount)(sr * 1.4);
    AVAudioPCMBuffer *buf = [[AVAudioPCMBuffer alloc] initWithPCMFormat:self.fxFormat frameCapacity:frames];
    buf.frameLength = frames;
    float *l = buf.floatChannelData[0];
    float *r = self.fxFormat.channelCount > 1 ? buf.floatChannelData[1] : l;
    for (AVAudioFrameCount i = 0; i < frames; i++) {
        double t = (double)i / sr;
        double env = (t < 0.015 ? t / 0.015 : exp(-t * 2.2)) * (t > 1.25 ? MAX(0.0, (1.4 - t) / 0.15) : 1.0);
        double sig = 0.28 * sin(2.0 * M_PI * 261.63 * t)
                   + 0.22 * sin(2.0 * M_PI * 329.63 * t)
                   + 0.18 * sin(2.0 * M_PI * 392.00 * t)
                   + 0.12 * sin(2.0 * M_PI * 523.25 * t)
                   + 0.06 * sin(2.0 * M_PI * 1046.5 * t);
        float v = (float)(sig * env);
        l[i] = v;
        if (r != l) r[i] = v;
    }
    if (!self.engine.isRunning) [self.engine startAndReturnError:nil];
    [self.fxPlayer stop];
    [self.fxPlayer scheduleBuffer:buf atTime:nil options:0 completionHandler:nil];
    [self.fxPlayer play];
}

- (void)windowWillClose:(NSNotification *)notification {
    if (self.unit && !self.saved && self.stateOutPath.length > 0 && ![self.stateOutPath isEqualToString:@"-"]) {
        self.saved = saveStateToPath(self.unit.AUAudioUnit, self.stateOutPath);
    }
    [self.engine stop];
    printJSON(@{ @"ok": @YES, @"stateSaved": @(self.saved), @"stateOut": self.stateOutPath ?: @"" });
    [NSApp terminate:nil];
}

- (void)showPluginView:(NSView *)pluginView {
    CGFloat w = MAX(480.0, pluginView.frame.size.width);
    CGFloat h = MAX(220.0, pluginView.frame.size.height);
    CGFloat barH = 44.0;
    NSRect winRect = NSMakeRect(0, 0, w, h + barH);
    NSWindow *win = [[NSWindow alloc] initWithContentRect:winRect
                                                styleMask:(NSWindowStyleMaskTitled | NSWindowStyleMaskClosable | NSWindowStyleMaskMiniaturizable | NSWindowStyleMaskResizable)
                                                  backing:NSBackingStoreBuffered
                                                    defer:NO];
    win.title = self.windowTitle.length ? self.windowTitle : @"HARMONIA · 第三方 Audio Unit 插件";
    win.delegate = self;

    NSView *root = [[NSView alloc] initWithFrame:winRect];
    root.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;

    pluginView.frame = NSMakeRect(0, barH, w, h);
    pluginView.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    [root addSubview:pluginView];

    NSView *bar = [[NSView alloc] initWithFrame:NSMakeRect(0, 0, w, barH)];
    bar.autoresizingMask = NSViewWidthSizable | NSViewMaxYMargin;
    bar.wantsLayer = YES;
    bar.layer.backgroundColor = [NSColor colorWithRed:0.09 green:0.10 blue:0.13 alpha:1.0].CGColor;

    NSButton *saveBtn = [NSButton buttonWithTitle:@"保存预设并同步回 Harmonia" target:self action:@selector(onSaveAndSync:)];
    saveBtn.bezelStyle = NSBezelStyleRounded;
    saveBtn.frame = NSMakeRect(w - 210, 8, 196, 28);
    saveBtn.autoresizingMask = NSViewMinXMargin;
    [bar addSubview:saveBtn];

    if ([self.unit isKindOfClass:[AVAudioUnitMIDIInstrument class]]) {
        NSButton *testBtn = [NSButton buttonWithTitle:@"实时试听和弦" target:self action:@selector(onTestNote:)];
        testBtn.bezelStyle = NSBezelStyleRounded;
        testBtn.frame = NSMakeRect(12, 8, 112, 28);
        [bar addSubview:testBtn];
    } else if (self.fxPlayer) {
        NSButton *fxBtn = [NSButton buttonWithTitle:@"实时试听效果" target:self action:@selector(onTestFxLoop:)];
        fxBtn.bezelStyle = NSBezelStyleRounded;
        fxBtn.frame = NSMakeRect(12, 8, 112, 28);
        [bar addSubview:fxBtn];
    }

    [root addSubview:bar];
    win.contentView = root;
    [win center];
    [win makeKeyAndOrderFront:nil];
    [NSApp activateIgnoringOtherApps:YES];
    self.window = win;
}

- (void)applicationDidFinishLaunching:(NSNotification *)notification {
    AudioComponentDescription desc = { parseFourCC(self.typeStr), parseFourCC(self.subStr), parseFourCC(self.mfrStr), 0, 0 };
    [AVAudioUnit instantiateWithComponentDescription:desc options:0 completionHandler:^(AVAudioUnit *unit, NSError *err) {
        dispatch_async(dispatch_get_main_queue(), ^{
            if (!unit || err) {
                printJSON(@{ @"ok": @NO, @"error": err.localizedDescription ?: @"无法打开插件界面" });
                [NSApp terminate:nil];
                return;
            }
            self.unit = unit;
            AVAudioEngine *engine = [[AVAudioEngine alloc] init];
            self.engine = engine;
            [engine attachNode:unit];
            AVAudioFormat *fmt = [engine.outputNode outputFormatForBus:0];
            if (!fmt || fmt.channelCount == 0 || fmt.sampleRate <= 0) {
                fmt = [[AVAudioFormat alloc] initStandardFormatWithSampleRate:44100 channels:2];
            }
            // 效果器 AU 必须连接输入总线，并挂接实时试听播放器供调参时即时听湿声
            if (![unit isKindOfClass:[AVAudioUnitMIDIInstrument class]] && unit.numberOfInputs > 0) {
                AVAudioPlayerNode *fxPlayer = [[AVAudioPlayerNode alloc] init];
                self.fxPlayer = fxPlayer;
                self.fxFormat = fmt;
                [engine attachNode:fxPlayer];
                [engine connect:fxPlayer to:unit format:fmt];
            }
            [engine connect:unit to:engine.mainMixerNode format:fmt];
            loadStateIfPresent(unit.AUAudioUnit, self.stateInPath);
            [engine startAndReturnError:nil];

            // 1. Prefer AUv2 CocoaUI when available
            UInt32 size = 0;
            if (AudioUnitGetPropertyInfo(unit.audioUnit, kAudioUnitProperty_CocoaUI, kAudioUnitScope_Global, 0, &size, NULL) == noErr && size > 0) {
                AudioUnitCocoaViewInfo *info = malloc(size);
                if (AudioUnitGetProperty(unit.audioUnit, kAudioUnitProperty_CocoaUI, kAudioUnitScope_Global, 0, info, &size) == noErr) {
                    NSURL *bundleURL = (__bridge_transfer NSURL *)info->mCocoaAUViewBundleLocation;
                    NSString *clsName = (__bridge_transfer NSString *)info->mCocoaAUViewClass[0];
                    NSBundle *bundle = [NSBundle bundleWithURL:bundleURL];
                    [bundle load];
                    Class cls = [bundle classNamed:clsName];
                    if (cls) {
                        id<AUCocoaUIBase> factory = [[cls alloc] init];
                        NSView *view = [factory uiViewForAudioUnit:unit.audioUnit withSize:NSMakeSize(920, 580)];
                        if (view) {
                            free(info);
                            [self showPluginView:view];
                            return;
                        }
                    }
                }
                free(info);
            }

            // 2. Fallback to AUv3 requestViewController or generic AUGenericView
            [unit.AUAudioUnit requestViewControllerWithCompletionHandler:^(NSViewController *vc) {
                dispatch_async(dispatch_get_main_queue(), ^{
                    if (vc && vc.view) {
                        [self showPluginView:vc.view];
                    } else {
                        AUGenericView *generic = [[AUGenericView alloc] initWithAudioUnit:unit.audioUnit];
                        generic.showsExpertParameters = YES;
                        [self showPluginView:generic];
                    }
                });
            }];
        });
    }];
}
@end

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc < 2) {
            printJSON(@{ @"ok": @NO, @"error": @"Usage: harmonia-au-host <scan|render-fx|render-inst|open-ui> ..." });
            return 2;
        }
        NSString *cmd = [NSString stringWithUTF8String:argv[1]];
        if ([cmd isEqualToString:@"scan"]) {
            return runScan();
        }
        if ([cmd isEqualToString:@"render-fx"] && argc >= 7) {
            NSString *st = argc >= 8 ? [NSString stringWithUTF8String:argv[7]] : @"";
            return runRenderFx([NSString stringWithUTF8String:argv[2]],
                               [NSString stringWithUTF8String:argv[3]],
                               [NSString stringWithUTF8String:argv[4]],
                               [NSString stringWithUTF8String:argv[5]],
                               [NSString stringWithUTF8String:argv[6]],
                               st);
        }
        if ([cmd isEqualToString:@"render-inst"] && argc >= 7) {
            NSString *st = argc >= 8 ? [NSString stringWithUTF8String:argv[7]] : @"";
            return runRenderInst([NSString stringWithUTF8String:argv[2]],
                                 [NSString stringWithUTF8String:argv[3]],
                                 [NSString stringWithUTF8String:argv[4]],
                                 [NSString stringWithUTF8String:argv[5]],
                                 [NSString stringWithUTF8String:argv[6]],
                                 st);
        }
        if ([cmd isEqualToString:@"open-ui"] && argc >= 5) {
            NSApplication *app = [NSApplication sharedApplication];
            [app setActivationPolicy:NSApplicationActivationPolicyRegular];
            HarmoniaPluginWindowDelegate *del = [[HarmoniaPluginWindowDelegate alloc] init];
            del.typeStr = [NSString stringWithUTF8String:argv[2]];
            del.subStr = [NSString stringWithUTF8String:argv[3]];
            del.mfrStr = [NSString stringWithUTF8String:argv[4]];
            del.stateInPath = argc >= 6 ? [NSString stringWithUTF8String:argv[5]] : @"";
            del.stateOutPath = argc >= 7 ? [NSString stringWithUTF8String:argv[6]] : @"";
            del.windowTitle = argc >= 8 ? [NSString stringWithUTF8String:argv[7]] : @"";
            app.delegate = del;
            [app run];
            return 0;
        }
        printJSON(@{ @"ok": @NO, @"error": @"Unknown command or missing arguments" });
        return 2;
    }
}
