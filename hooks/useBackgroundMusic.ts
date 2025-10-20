import { useEffect, useRef } from 'react';
import { GameState } from '../types';

interface UseBackgroundMusicProps {
  gameState: GameState;
  level: number;
  isMusicMuted: boolean;
  isMasterMuted: boolean;
}

// C Major arpeggio frequencies (C4, E4, G4, C5)
const NOTE_SEQUENCE = [261.63, 329.63, 392.00, 523.25];
const NOTE_DURATION_MS = 250; // Tempo of the music
const MAIN_VOLUME = 0.08;
const HARMONY_VOLUME = 0.04;

export const useBackgroundMusic = ({ gameState, level, isMusicMuted, isMasterMuted }: UseBackgroundMusicProps) => {
  const audioContextRef = useRef<AudioContext | null>(null);
  const mainOscillatorRef = useRef<OscillatorNode | null>(null);
  const mainGainRef = useRef<GainNode | null>(null);
  const harmonyOscillatorRef = useRef<OscillatorNode | null>(null);
  const harmonyGainRef = useRef<GainNode | null>(null);
  
  const noteTimeoutRef = useRef<number | null>(null);
  const isPlayingRef = useRef(false);
  const currentNoteIndexRef = useRef(0);

  const stopMusic = () => {
    if (noteTimeoutRef.current) {
      clearTimeout(noteTimeoutRef.current);
      noteTimeoutRef.current = null;
    }
    if (mainOscillatorRef.current) {
      mainOscillatorRef.current.stop();
      mainOscillatorRef.current.disconnect();
      mainOscillatorRef.current = null;
    }
     if (harmonyOscillatorRef.current) {
      harmonyOscillatorRef.current.stop();
      harmonyOscillatorRef.current.disconnect();
      harmonyOscillatorRef.current = null;
    }
    isPlayingRef.current = false;
  };
  
  const playNextNote = (currentLevel: number) => {
    if (!isPlayingRef.current || !audioContextRef.current) return;
    
    const context = audioContextRef.current;
    const now = context.currentTime;

    // Create new oscillators for each note to ensure clean sound
    mainOscillatorRef.current = context.createOscillator();
    mainGainRef.current = context.createGain();
    harmonyOscillatorRef.current = context.createOscillator();
    harmonyGainRef.current = context.createGain();

    mainOscillatorRef.current.connect(mainGainRef.current);
    mainGainRef.current.connect(context.destination);
    harmonyOscillatorRef.current.connect(harmonyGainRef.current);
    harmonyGainRef.current.connect(context.destination);
    
    // Pitch shift calculation: 1 semitone = 2^(1/12)
    const pitchShiftMultiplier = Math.pow(2, (currentLevel - 1) / 12);
    
    // Main note
    const baseFrequency = NOTE_SEQUENCE[currentNoteIndexRef.current];
    const mainFrequency = baseFrequency * pitchShiftMultiplier;
    mainOscillatorRef.current.frequency.setValueAtTime(mainFrequency, now);
    mainOscillatorRef.current.type = 'sine';
    mainGainRef.current.gain.setValueAtTime(MAIN_VOLUME, now);
    mainGainRef.current.gain.exponentialRampToValueAtTime(0.0001, now + (NOTE_DURATION_MS / 1000) * 0.9);

    // Harmony note (Perfect 5th)
    const harmonyFrequency = mainFrequency * 1.5;
    harmonyOscillatorRef.current.frequency.setValueAtTime(harmonyFrequency, now);
    harmonyOscillatorRef.current.type = 'triangle';
    harmonyGainRef.current.gain.setValueAtTime(HARMONY_VOLUME, now);
    harmonyGainRef.current.gain.exponentialRampToValueAtTime(0.0001, now + (NOTE_DURATION_MS / 1000) * 0.9);
    
    mainOscillatorRef.current.start(now);
    harmonyOscillatorRef.current.start(now);
    mainOscillatorRef.current.stop(now + NOTE_DURATION_MS / 1000);
    harmonyOscillatorRef.current.stop(now + NOTE_DURATION_MS / 1000);

    // Schedule next note
    currentNoteIndexRef.current = (currentNoteIndexRef.current + 1) % NOTE_SEQUENCE.length;
    noteTimeoutRef.current = window.setTimeout(() => playNextNote(currentLevel), NOTE_DURATION_MS);
  }

  const startMusic = (startLevel: number) => {
    if (isPlayingRef.current) return;

    if (!audioContextRef.current) {
        try {
            audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        } catch (e) {
            console.error("Web Audio API is not supported in this browser");
            return;
        }
    }
    
    if (audioContextRef.current.state === 'suspended') {
        audioContextRef.current.resume();
    }
    
    isPlayingRef.current = true;
    currentNoteIndexRef.current = 0;
    playNextNote(startLevel);
  };

  useEffect(() => {
    const shouldPlay = gameState === 'playing' && !isMusicMuted && !isMasterMuted;

    if (shouldPlay && !isPlayingRef.current) {
      startMusic(level);
    } else if (!shouldPlay && isPlayingRef.current) {
      stopMusic();
    }
  }, [gameState, level, isMusicMuted, isMasterMuted]);

  // Cleanup on component unmount
  useEffect(() => {
    return () => {
      stopMusic();
      audioContextRef.current?.close();
    };
  }, []);
};