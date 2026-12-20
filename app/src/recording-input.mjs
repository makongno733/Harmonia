export function requestRecordingInput(mediaDevices, deviceId = '') {
  const audio = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false
  };
  if (deviceId && deviceId !== 'default') audio.deviceId = { exact: deviceId };
  return mediaDevices.getUserMedia({ audio, video: false });
}
