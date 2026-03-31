import { InferenceSession, Tensor } from 'onnxruntime-react-native';
import LiveAudioStream from 'react-native-live-audio-stream';
import { Platform, Linking } from 'react-native';
import notifee, { AndroidImportance, AndroidCategory } from '@notifee/react-native';
import { startVoiceForegroundService, stopVoiceForegroundService } from './backgroundService';

let wakeListening = false;
let onWakeCallback = null;

// ONNX Sessions
let sessMel = null;
let sessEmb = null;
let sessWwd = null;

// Audio Buffer
let audioBuffer = new Float32Array(0);

/**
 * Initialize the OpenWakeWord ONNX pipeline.
 */
const initSessions = async () => {
  try {
    if (sessWwd) return true;

    console.log('🧠 Initializing OpenWakeWord ONNX sessions...');
    
    // Hard Fix: Load from assets root (no prefix/folders) with explicit protocol
    sessMel = await InferenceSession.create('asset:///melspectrogram.onnx');
    sessEmb = await InferenceSession.create('asset:///embedding_model.onnx');
    sessWwd = await InferenceSession.create('asset:///hey_jarvis.onnx');

    console.log('✅ ONNX Sessions Ready.');
    return true;
  } catch (err) {
    console.error('❌ Failed to init ONNX sessions:', err.message);
    return false;
  }
};

/**
 * Main Inference Logic
 */
const processAudio = async (pcmData) => {
  if (!sessWwd) return;

  try {
    // 1. Convert PCM16 to Float32
    const float32 = new Float32Array(pcmData.length / 2);
    for (let i = 0; i < float32.length; i++) {
      const s = (pcmData[i * 2 + 1] << 8) | pcmData[i * 2];
      float32[i] = (s >= 0x8000 ? s - 0x10000 : s) / 32768.0;
    }

    // Accumulate buffer (OpenWakeWord expects ~1280ms window, but we can process in smaller chunks)
    // Simplified for mobile performance: we focus on the most recent 1280ms
    const newBuf = new Float32Array(audioBuffer.length + float32.length);
    newBuf.set(audioBuffer);
    newBuf.set(float32, audioBuffer.length);
    audioBuffer = newBuf.slice(-20480); // Keep last 1.28s @ 16kHz

    if (audioBuffer.length < 20480) return;

    // 2. Run Mel-Spectrogram
    const melInput = new Tensor('float32', audioBuffer, [1, 20480]);
    const melOutput = await sessMel.run({ input: melInput });
    
    // 3. Run Embedding
    const embOutput = await sessEmb.run({ input: melOutput.output });

    // 4. Run WakeWord Classifier
    const wwdOutput = await sessWwd.run({ input: embOutput.output });
    
    const score = wwdOutput.output.data[0];
    if (score > 0.5) {
      console.log(`🎯 WAKE WORD DETECTED (Score: ${score.toFixed(2)})`);
      
      // 1. Trigger App Launch (Full-Screen Intent)
      await triggerAppLaunch();

      // 2. Callback for active UI
      onWakeCallback?.('hey jarvis');
    }
  } catch (err) {
    // console.log('Inference Error:', err.message);
  }
};

/**
 * Fires a high-priority notification that triggers a Full-Screen Intent to open the app.
 */
const triggerAppLaunch = async () => {
  const channelId = await notifee.createChannel({
    id: 'wake-word-trigger',
    name: 'Wake Word Trigger',
    importance: AndroidImportance.HIGH,
  });

  await notifee.displayNotification({
    title: '🔔 Hey Reminder!',
    body: 'Opening Voice Assistant...',
    android: {
      channelId,
      category: AndroidCategory.ALARM,
      importance: AndroidImportance.HIGH,
      fullScreenAction: {
        id: 'default',
        // Launch the main activity
      },
      pressAction: {
        id: 'default',
        launchActivity: 'default',
      },
    },
  });
};

/**
 * Starts the high-performance background listener.
 */
export const startWakeWord = async (onWake) => {
  if (wakeListening) return;

  const ready = await initSessions();
  if (!ready) return;

  // Start Foreground Service (Android Requirement)
  await startVoiceForegroundService();

  onWakeCallback = onWake;
  wakeListening = true;

  // Audio Stream Config (16kHz, Mono, PCM)
  const options = {
    sampleRate: 16000,
    channels: 1,
    bitsPerSample: 16,
    audioSource: 6, // VOICE_RECOGNITION
  };

  LiveAudioStream.init(options);
  LiveAudioStream.on('data', (data) => {
    // Data is base64 encoded
    const pcm = Uint8Array.from(atob(data), c => c.charCodeAt(0));
    processAudio(pcm);
  });

  LiveAudioStream.start();
  console.log('🎙 OpenWakeWord listener started.');
};

/**
 * Stops the background listener.
 */
export const stopWakeWord = async () => {
  wakeListening = false;
  onWakeCallback = null;
  LiveAudioStream.stop();
  await stopVoiceForegroundService();
};

export const isWakeWordActive = () => wakeListening;