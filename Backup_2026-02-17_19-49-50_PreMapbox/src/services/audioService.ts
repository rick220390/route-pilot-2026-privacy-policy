/**
 * Audio service for playing alert sounds
 */

import { Audio } from 'expo-av';

// Track if audio mode has been configured
let audioModeConfigured = false;

/**
 * Ensure audio mode is configured for playback
 */
const ensureAudioMode = async () => {
  if (!audioModeConfigured) {
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      shouldDuckAndroid: true,
    });
    audioModeConfigured = true;
    console.log('🔊 Audio mode configured for playback');
  }
};

/**
 * Play an alert sound when approaching a bus stop
 * Uses the busstoparrival mp3 file
 */
export const playApproachingStopSound = async () => {
  try {
    console.log('🚏 Playing approaching stop alert sound');
    await ensureAudioMode();
    
    const { sound } = await Audio.Sound.createAsync(
      require('../../assets/sounds/busstoparrival4recodednavmoderoutes.mp3'),
      { volume: 0.8 }
    );
    
    await sound.playAsync();
    
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) {
        sound.unloadAsync();
      }
    });
  } catch (error) {
    console.warn('Could not play approaching stop sound:', error);
  }
};

/**
 * Play an alert sound when approaching a speed camera
 * Uses the speedCamAlert.mp3 audio file
 */
export const playSpeedCameraAlert = async () => {
  try {
    console.log('📸 Playing speed camera alert sound');
    await ensureAudioMode();
    
    const { sound } = await Audio.Sound.createAsync(
      require('../../assets/sounds/speedCamAlert.mp3'),
      { volume: 1.0 }
    );
    
    await sound.playAsync();
    
    // Clean up after sound finishes playing
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) {
        sound.unloadAsync();
      }
    });
  } catch (error) {
    console.warn('Could not play speed camera alert sound:', error);
  }
};

/**
 * Play an alert sound when rerouting occurs
 * Uses the GPSreroutesound.mp3 audio file
 */
export const playRerouteSound = async () => {
  try {
    console.log('🔄 Playing reroute alert sound');
    await ensureAudioMode();
    
    const { sound } = await Audio.Sound.createAsync(
      require('../../assets/sounds/GPSreroutesound.mp3'),
      { volume: 0.8 }
    );
    
    await sound.playAsync();
    
    // Clean up after sound finishes playing
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) {
        sound.unloadAsync();
      }
    });
  } catch (error) {
    console.warn('Could not play reroute sound:', error);
  }
};

/**
 * Play an alert sound when arriving at a bus stop
 * Uses the busstoparrival4recodednavmoderoutes.mp3 audio file
 */
export const playBusStopArrivalSound = async () => {
  try {
    console.log('🚏 Playing bus stop arrival sound');
    await ensureAudioMode();
    
    const { sound } = await Audio.Sound.createAsync(
      require('../../assets/sounds/busstoparrival4recodednavmoderoutes.mp3'),
      { volume: 0.9 }
    );
    
    await sound.playAsync();
    
    // Clean up after sound finishes playing
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) {
        sound.unloadAsync();
      }
    });
  } catch (error) {
    console.warn('Could not play bus stop arrival sound:', error);
  }
};

