import Foundation
import Speech

let args = CommandLine.arguments
if args.count < 2 {
    fputs("Usage: harmonia-speech <audio-file> [locale]\n", stderr)
    exit(2)
}

let audioURL = URL(fileURLWithPath: args[1])
let localeId = args.count >= 3 ? args[2] : "zh-CN"

let semaphore = DispatchSemaphore(value: 0)
var authStatus: SFSpeechRecognizerAuthorizationStatus = .notDetermined

SFSpeechRecognizer.requestAuthorization { status in
    authStatus = status
    semaphore.signal()
}
_ = semaphore.wait(timeout: .now() + 15)

guard authStatus == .authorized else {
    fputs("ERR_AUTH:\(authStatus.rawValue)\n", stderr)
    exit(3)
}

guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: localeId)) ?? SFSpeechRecognizer() else {
    fputs("ERR_NO_RECOGNIZER\n", stderr)
    exit(4)
}

guard recognizer.isAvailable else {
    fputs("ERR_UNAVAILABLE\n", stderr)
    exit(5)
}

func recognize(onDevice: Bool) -> (text: String, error: String?) {
    let request = SFSpeechURLRecognitionRequest(url: audioURL)
    request.shouldReportPartialResults = true
    if #available(macOS 10.15, *) {
        if onDevice && recognizer.supportsOnDeviceRecognition {
            request.requiresOnDeviceRecognition = true
        }
    }
    let done = DispatchSemaphore(value: 0)
    var bestText = ""
    var lastError: String? = nil
    let task = recognizer.recognitionTask(with: request) { result, error in
        if let r = result {
            let s = r.bestTranscription.formattedString
            if !s.isEmpty { bestText = s }
            if r.isFinal { done.signal() }
        } else if let e = error {
            lastError = e.localizedDescription
            done.signal()
        }
    }
    if done.wait(timeout: .now() + 20) == .timedOut {
        task.cancel()
    }
    return (bestText.trimmingCharacters(in: .whitespacesAndNewlines), lastError)
}

// 先尝试本机离线识别；若离线返回空则自动回退系统标准识别
var res = recognize(onDevice: true)
if res.text.isEmpty {
    let fallback = recognize(onDevice: false)
    if !fallback.text.isEmpty {
        res = fallback
    } else if res.error == nil {
        res.error = fallback.error
    }
}

if !res.text.isEmpty {
    print(res.text)
    exit(0)
}
if let err = res.error {
    fputs("ERR_RECOGNIZE:\(err)\n", stderr)
    exit(7)
}
print("")
exit(0)
