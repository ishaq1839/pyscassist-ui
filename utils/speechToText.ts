/**
 * Speech-to-Text utility
 * 
 * Supports two methods:
 * 1. Web Speech API (FREE, browser-only, no API key needed)
 * 2. Google Cloud Speech-to-Text API (Free tier: 0-60 min/month, then paid)
 * 
 * The code will try Web Speech API first (if available), then fall back to Google Cloud.
 */

const GOOGLE_CLOUD_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY;
const GOOGLE_CLOUD_STT_URL = 'https://speech.googleapis.com/v1/speech:recognize';

export interface SpeechToTextOptions {
  languageCode?: string;
  sampleRateHertz?: number;
  encoding?: 'LINEAR16' | 'FLAC' | 'MULAW' | 'AMR' | 'AMR_WB' | 'OGG_OPUS' | 'SPEEX_WITH_HEADER_BYTE';
}

/**
 * Convert audio file to text
 * Tries Web Speech API first (free, browser-only), then falls back to Google Cloud
 * @param audioUri - URI of the audio file to transcribe
 * @param options - Optional configuration for speech recognition
 * @returns Transcribed text
 */
export async function transcribeAudio(
  audioUri: string,
  options: SpeechToTextOptions = {}
): Promise<string> {
  // Try Web Speech API first (completely free, but browser-only)
  // Note: Web Speech API doesn't work with audio files, so skip it for now
  // if (typeof window !== 'undefined' && ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
  //   return transcribeWithWebSpeechAPI(audioUri, options);
  // }

  // Fall back to Google Cloud Speech-to-Text
  if (!GOOGLE_CLOUD_API_KEY) {
    throw new Error(
      'Speech-to-Text not available. Web Speech API is not supported on this platform, and Google Cloud API key is not configured. Please set EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY in your .env file, or use a browser that supports Web Speech API.'
    );
  }

  try {
    // Read audio file
    const response = await fetch(audioUri);
    const blob = await response.blob();
    
    // Convert blob to base64
    const base64Audio = await blobToBase64(blob);

    // Google Cloud Speech-to-Text requires specific encoding
    // expo-av records in different formats on different platforms
    // We'll try multiple encodings or use the most compatible one
    
    // For mobile (iOS/Android), expo-av typically records as:
    // - iOS: CAF (Core Audio Format) with Linear PCM or M4A
    // - Android: 3GP/AMR or M4A
    // - Web: WebM/Opus
    
    // Google Cloud supports: LINEAR16, FLAC, MULAW, AMR, AMR_WB, OGG_OPUS, SPEEX_WITH_HEADER_BYTE
    // Note: M4A/AAC is NOT directly supported, so we need to convert or use a different format
    
    // Try to detect format from URI
    const audioFormat = audioUri.toLowerCase();
    let encoding: string = 'LINEAR16'; // Default, most compatible
    
    if (audioFormat.includes('.3gp') || audioFormat.includes('amr')) {
      encoding = 'AMR_WB'; // Android AMR Wideband
    } else if (audioFormat.includes('.caf') || audioFormat.includes('pcm') || audioFormat.includes('wav')) {
      encoding = 'LINEAR16'; // Linear PCM
    } else if (audioFormat.includes('.flac')) {
      encoding = 'FLAC';
    } else if (audioFormat.includes('.ogg') || audioFormat.includes('.opus') || audioFormat.includes('webm')) {
      encoding = 'OGG_OPUS';
    } else if (audioFormat.includes('.m4a') || audioFormat.includes('.aac')) {
      // M4A/AAC is not directly supported by Google Cloud
      // We'll try LINEAR16 as fallback, but this might not work
      // Better solution: record in a supported format
      console.warn('⚠️ [Speech-to-Text] M4A/AAC format detected. Google Cloud may not support this. Trying LINEAR16 encoding.');
      encoding = 'LINEAR16';
    }

    // Prepare request body
    const requestBody = {
      config: {
        encoding: encoding as any,
        sampleRateHertz: options.sampleRateHertz || 16000,
        languageCode: options.languageCode || 'en-US',
        alternativeLanguageCodes: ['en-US', 'en-GB'],
        enableAutomaticPunctuation: true,
        enableWordTimeOffsets: false,
      },
      audio: {
        content: base64Audio,
      },
    };

    console.log('📤 [Speech-to-Text] Sending request:', {
      encoding: requestBody.config.encoding,
      sampleRate: requestBody.config.sampleRateHertz,
      languageCode: requestBody.config.languageCode,
      audioContentLength: base64Audio.length,
      audioUri: audioUri.substring(0, 50) + '...',
    });

    // Call Google Cloud Speech-to-Text API
    const apiResponse = await fetch(
      `${GOOGLE_CLOUD_STT_URL}?key=${GOOGLE_CLOUD_API_KEY}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      }
    );

    if (!apiResponse.ok) {
      const errorData = await apiResponse.json();
      const errorMessage = errorData.error?.message || `API request failed: ${apiResponse.statusText}`;
      
      // Provide helpful error message for common issues
      if (errorMessage.includes('blocked') || errorMessage.includes('not enabled')) {
        throw new Error(
          `Speech-to-Text API is blocked or not enabled. Please:\n` +
          `1. Go to https://console.cloud.google.com/apis/library\n` +
          `2. Search for "Cloud Speech-to-Text API"\n` +
          `3. Click on it and click "Enable"\n` +
          `4. Make sure your API key has access to this API`
        );
      }
      
      throw new Error(errorMessage);
    }

    const data = await apiResponse.json();

    // Log the response for debugging
    console.log('🔍 [Speech-to-Text] API Response:', JSON.stringify(data, null, 2));

    // Extract transcribed text
    if (data.results && data.results.length > 0) {
      const result = data.results[0];
      
      // Check if alternatives exist
      if (!result.alternatives || result.alternatives.length === 0) {
        console.error('❌ [Speech-to-Text] No alternatives in result:', JSON.stringify(result, null, 2));
        throw new Error(
          'No transcription alternatives found. This usually means:\n' +
          '1. The audio encoding doesn\'t match (try recording in a different format)\n' +
          '2. The audio is too quiet or unclear\n' +
          '3. The audio format is not supported by Google Cloud'
        );
      }
      
      const alternative = result.alternatives[0];
      
      // Check if alternative object is empty (no transcript field)
      if (!alternative || Object.keys(alternative).length === 0) {
        console.error('❌ [Speech-to-Text] Alternative object is empty:', alternative);
        throw new Error(
          'Audio was processed but no speech was detected. Possible causes:\n' +
          '1. Audio encoding mismatch - the format doesn\'t match what we told Google Cloud\n' +
          '2. Audio is too quiet or silent\n' +
          '3. Audio format not supported\n\n' +
          'Try recording again with clear speech for at least 2-3 seconds.'
        );
      }
      
      const transcript = alternative.transcript;
      
      // Check if transcript exists and is a string
      if (transcript === undefined || transcript === null) {
        console.error('❌ [Speech-to-Text] Transcript is null/undefined. Alternative:', JSON.stringify(alternative, null, 2));
        throw new Error(
          'Transcript is missing in API response. The audio encoding may be incorrect.\n' +
          'The recording format might not match Google Cloud\'s requirements.'
        );
      }
      
      if (typeof transcript !== 'string') {
        console.error('❌ [Speech-to-Text] Transcript is not a string. Type:', typeof transcript, 'Value:', transcript);
        throw new Error(`Invalid transcription result: transcript is ${typeof transcript}, expected string`);
      }
      
      // Return empty string if transcript is empty (better than error)
      if (transcript.trim().length === 0) {
        console.warn('⚠️ [Speech-to-Text] Transcript is empty');
        throw new Error('Transcription returned empty result. Please try speaking more clearly and for longer (2-3 seconds minimum).');
      }
      
      return transcript;
    } else {
      console.error('❌ [Speech-to-Text] No results in API response:', JSON.stringify(data, null, 2));
      throw new Error('No transcription results found in API response. The audio might be too short, unclear, or in an unsupported format.');
    }
  } catch (error) {
    console.error('Speech-to-Text error:', error);
    if (error instanceof Error) {
      throw error;
    }
    throw new Error('Failed to transcribe audio');
  }
}

/**
 * Convert blob to base64 string
 */
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = (reader.result as string).split(',')[1];
      resolve(base64String);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Transcribe audio using Web Speech API (FREE, browser-only)
 */
async function transcribeWithWebSpeechAPI(
  audioUri: string,
  options: SpeechToTextOptions = {}
): Promise<string> {
  return new Promise((resolve, reject) => {
    // Web Speech API requires direct microphone access, not audio files
    // For now, we'll indicate this limitation
    reject(new Error(
      'Web Speech API requires direct microphone access. For file-based transcription, please use Google Cloud Speech-to-Text API or send the audio to your backend for processing.'
    ));
  });
}

/**
 * Check if Speech-to-Text is configured
 * Returns true if Web Speech API is available OR Google Cloud API key is set
 */
export function isSpeechToTextConfigured(): boolean {
  // Check for Web Speech API (free, browser-only)
  if (typeof window !== 'undefined' && ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
    return true;
  }
  // Check for Google Cloud API key
  return !!GOOGLE_CLOUD_API_KEY;
}
