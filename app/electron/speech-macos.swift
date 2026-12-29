import Foundation
import Speech

let args = CommandLine.arguments
if args.count < 2 {
    fputs("Usage: harmonia-speech <audio-file> [locale] [out-json-file]\n", stderr)
    exit(2)
}

let audioURL = URL(fileURLWithPath: args[1])
let localeId = args.count >= 3 && !args[2].isEmpty ? args[2] : "zh-CN"
let outJsonPath: String? = args.count >= 4 && !args[3].isEmpty ? args[3] : nil

func finish(ok: Bool, text: String = "", code: String = "", error: String = "", exitCode: Int32 = 0) -> Never {
    if let path = outJsonPath {
        var payload: [String: Any] = ["ok": ok, "text": text]
        if !code.isEmpty { payload["code"] = code }
        if !error.isEmpty { payload["error"] = error }
        if let data = try? JSONSerialization.data(withJSONObject: payload, options: []) {
            try? data.write(to: URL(fileURLWithPath: path), options: .atomic)
        }
    }
    if ok {
        print(text)
    } else {
        fputs("\(code):\(error)\n", stderr)
    }
    exit(exitCode)
}

func waitForFlag(_ done: @escaping () -> Bool, timeout: TimeInterval) -> Bool {
    let deadline = Date().addingTimeInterval(timeout)
    while !done() && Date() < deadline {
        RunLoop.main.run(mode: .default, before: Date().addingTimeInterval(0.05))
    }
    return done()
}

// 1) 请求语音识别权限（在 RunLoop 上等待，避免阻塞主线程导致系统回调卡死）
var authDone = false
var authStatus: SFSpeechRecognizerAuthorizationStatus = SFSpeechRecognizer.authorizationStatus()
if authStatus == .notDetermined {
    SFSpeechRecognizer.requestAuthorization { status in
        DispatchQueue.main.async {
            authStatus = status
            authDone = true
        }
    }
    _ = waitForFlag({ authDone }, timeout: 25)
}

guard authStatus == .authorized else {
    finish(ok: false, code: "ERR_AUTH", error: "status=\(authStatus.rawValue)", exitCode: 3)
}

guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: localeId)) ?? SFSpeechRecognizer() else {
    finish(ok: false, code: "ERR_NO_RECOGNIZER", error: "No speech recognizer for \(localeId)", exitCode: 4)
}

guard recognizer.isAvailable else {
    finish(ok: false, code: "ERR_UNAVAILABLE", error: "Speech recognizer unavailable", exitCode: 5)
}

func recognize(onDevice: Bool, timeoutSec: TimeInterval) -> (text: String, error: String?) {
    let request = SFSpeechURLRecognitionRequest(url: audioURL)
    request.shouldReportPartialResults = true
    if #available(macOS 10.15, *) {
        if onDevice && recognizer.supportsOnDeviceRecognition {
            request.requiresOnDeviceRecognition = true
        }
    }
    var finished = false
    var bestText = ""
    var lastError: String? = nil
    let task = recognizer.recognitionTask(with: request) { result, error in
        DispatchQueue.main.async {
            if let r = result {
                let s = r.bestTranscription.formattedString
                if !s.isEmpty { bestText = s }
                if r.isFinal { finished = true }
            } else if let e = error {
                lastError = e.localizedDescription
                finished = true
            }
        }
    }
    if !waitForFlag({ finished }, timeout: timeoutSec) {
        task.cancel()
    }
    return (bestText.trimmingCharacters(in: .whitespacesAndNewlines), lastError)
}

// 2) 若设备支持离线识别则优先离线（13s），失败再回退在线（13s），总耗时 <= 26s 低于主进程 35s 强杀阈值；
//    不支持离线识别时直接执行单次在线识别（24s），避免重复发起两次相同请求。
var res: (text: String, error: String?) = ("", nil)
var canOnDevice = false
if #available(macOS 10.15, *) {
    canOnDevice = recognizer.supportsOnDeviceRecognition
}
if canOnDevice {
    res = recognize(onDevice: true, timeoutSec: 13)
    if res.text.isEmpty {
        let fallback = recognize(onDevice: false, timeoutSec: 13)
        if !fallback.text.isEmpty {
            res = fallback
        } else if res.error == nil {
            res.error = fallback.error
        }
    }
} else {
    res = recognize(onDevice: false, timeoutSec: 24)
}

if !res.text.isEmpty {
    finish(ok: true, text: res.text, exitCode: 0)
}
if let err = res.error {
    finish(ok: false, code: "ERR_RECOGNIZE", error: err, exitCode: 7)
}
finish(ok: true, text: "", exitCode: 0)
