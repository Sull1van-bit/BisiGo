import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import {
  getLevelById,
  getSignByClass,
  generateExerciseSteps,
  generateCharacterPracticeSteps,
  formatSignLabel,
} from '../curriculum';
import { ExerciseStep, RoboflowPrediction, SignData, ComboMilestone, CompletionReward } from '../types';
import { DuoButton } from '../components/DuoButton';
import { DuoCard } from '../components/DuoCard';
import { ChibiSignDemonstrator } from '../components/ChibiSignDemonstrator';
import { SentenceSignDemonstrator } from '../components/SentenceSignDemonstrator';
import { Mascot } from '../components/Mascot';
import { Modal } from '../components/Modal';
import { ThemeToggle } from '../components/ThemeToggle';
import { getXpLevelInfo } from '../utils/progression';
import { motion, AnimatePresence } from 'framer-motion';
import {
  advanceChainedCamera,
  ChainedCameraState,
  createChainedCameraState,
  gradeWordBankSelection,
} from '../utils/sentenceExercise';
import {
  captureVideoFrame,
  createSignConfirmationState,
  DEFAULT_CONFIRMATION_FRAMES,
  detectPatuliSignFromCanvas,
  preloadPatuliModel,
  SignConfirmationState,
  stepSignConfirmation,
  TARGET_CONFIDENCE_THRESHOLD,
} from '../ml';
import {
  getAudioSettings,
  playSfx,
  setAdaptiveMusic,
  subscribeAudioSettings,
  toggleAudioMute,
} from '../utils/audio';
import confetti from 'canvas-confetti';
import {
  X,
  Check,
  Lightning,
  Flame,
  Camera,
  CameraSlash,
  Info,
  ArrowCounterClockwise,
  ArrowRight,
  Trash,
  SpeakerHigh,
  SpeakerSlash,
  Crown,
  Sparkle,
  DeviceMobileCamera,
} from '@phosphor-icons/react';

const MOBILE_CAM_TIP_KEY = 'bisigo_mobile_cam_tip_ack';

const isMobileDevice = (): boolean => {
  if (typeof window === 'undefined') return false;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(window.navigator.userAgent);
  const coarseSmall =
    Boolean(window.matchMedia?.('(pointer: coarse)').matches) && window.innerWidth < 900;
  return uaMobile || coarseSmall;
};

const getCharacterForSign = (sign: SignData): 'rafael' | 'kana' => {
  if (sign.unitId === 'unit-1' || sign.unitId === 'unit-3' || sign.modelCategory === 'abjad') {
    return 'rafael';
  }
  return 'kana';
};

export const LessonPage: React.FC = () => {
  const { levelId, category, signClass } = useParams<{
    levelId?: string;
    category?: string;
    signClass?: string;
  }>();
  const navigate = useNavigate();
  const {
    user,
    language,
    currentCombo,
    bestCombo,
    recordCorrectAnswer,
    recordWrongAnswer,
    completeLevel,
    completePracticeSession,
    getCharacterMastery,
    loginAsGuest,
    t,
  } = useApp();

  const isCharacterPractice = category === 'abjad' || category === 'angka';
  const characterCategory = isCharacterPractice ? (category as 'abjad' | 'angka') : null;
  const decodedSignClass = signClass ? decodeURIComponent(signClass) : undefined;
  const exitRoute = isCharacterPractice
    ? characterCategory === 'angka'
      ? '/characters?tab=angka'
      : '/characters'
    : '/learn';

  // Ensure user session exists (auto-guest for direct character practice links, /auth redirect for Learn lessons)
  useEffect(() => {
    if (!user) {
      if (isCharacterPractice) {
        loginAsGuest();
      } else {
        navigate('/auth', { replace: true });
      }
    }
  }, [user, isCharacterPractice, loginAsGuest, navigate]);

  // Load level metadata in Learn mode
  const levelInfo = useMemo(() => {
    if (isCharacterPractice || !levelId) return null;
    return getLevelById(levelId);
  }, [isCharacterPractice, levelId]);

  // Generate exercise steps for either Learn Mode or Character Practice Mode
  const steps: ExerciseStep[] = useMemo(() => {
    if (isCharacterPractice && characterCategory) {
      return generateCharacterPracticeSteps(characterCategory, decodedSignClass);
    }
    if (!levelInfo) return [];
    return generateExerciseSteps(levelInfo.level, levelInfo.unit);
  }, [isCharacterPractice, characterCategory, decodedSignClass, levelInfo]);

  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  // Session performance metrics (refs so rapid transitions always read latest values)
  const sessionStatsRef = useRef({
    correctCount: 0,
    mistakes: 0,
    skippedCount: 0,
    maxSessionCombo: 0,
  });

  // Game-feel & mascot celebration state
  const [comboToast, setComboToast] = useState<{
    milestone: ComboMilestone;
    character: 'rafael' | 'kana';
    bounceKey: number;
  } | null>(null);
  const [comboSpotlight, setComboSpotlight] = useState<{
    milestone: ComboMilestone;
    character: 'rafael' | 'kana';
    bounceKey: number;
  } | null>(null);
  const [floatingPop, setFloatingPop] = useState<{
    id: number;
    text: string;
    tone: 'blue' | 'gold' | 'fire';
  } | null>(null);
  const [brokenComboNotice, setBrokenComboNotice] = useState<number | null>(null);
  const [shakeActive, setShakeActive] = useState(false);
  const [displayedXp, setDisplayedXp] = useState(0);
  const [barXp, setBarXp] = useState(0);
  const juiceTimersRef = useRef<number[]>([]);

  const scheduleJuiceTimer = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      juiceTimersRef.current = juiceTimersRef.current.filter(tId => tId !== id);
      fn();
    }, ms);
    juiceTimersRef.current.push(id);
  };

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const fireConfetti = (opts: confetti.Options) => {
    if (prefersReducedMotion()) return;
    try {
      confetti(opts);
    } catch {
      // Ignore canvas-confetti fallback errors in headless environments
    }
  };

  // Reset step index and session telemetry if route params change
  useEffect(() => {
    setCurrentStepIndex(0);
    setIsCompletedModalOpen(false);
    setEarnedSummary(null);
    setPracticedCharacterClasses([]);
    setCharacterMasterySummary(null);
    sessionStatsRef.current = {
      correctCount: 0,
      mistakes: 0,
      skippedCount: 0,
      maxSessionCombo: 0,
    };
    setComboToast(null);
    setComboSpotlight(null);
    setFloatingPop(null);
    setBrokenComboNotice(null);
    setShakeActive(false);
  }, [levelId, characterCategory, decodedSignClass]);

  // Quiz & Word-Bank state
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [selectedWordIndices, setSelectedWordIndices] = useState<number[]>([]);
  const [quizChecked, setQuizChecked] = useState(false);
  const [isAnswerCorrect, setIsAnswerCorrect] = useState(false);

  // Chained camera state (mirrored in ref so scanFrame reads latest activeSlotIndex without restarting webcam)
  const [chainedState, setChainedState] = useState<ChainedCameraState | null>(null);
  const chainedStateRef = useRef<ChainedCameraState | null>(null);
  const [slotFeedback, setSlotFeedback] = useState<string | null>(null);
  const slotFeedbackTimerRef = useRef<number | null>(null);

  const updateChainedState = (next: ChainedCameraState | null) => {
    chainedStateRef.current = next;
    setChainedState(next);
  };

  const triggerSlotFeedback = (signLabel: string) => {
    playSfx('slotMatch');
    if (slotFeedbackTimerRef.current !== null) {
      window.clearTimeout(slotFeedbackTimerRef.current);
    }
    setSlotFeedback(signLabel);
    slotFeedbackTimerRef.current = window.setTimeout(() => {
      setSlotFeedback(null);
      slotFeedbackTimerRef.current = null;
    }, 1400);
  };

  const [audioMuted, setAudioMuted] = useState(() => getAudioSettings().muted);
  useEffect(() => subscribeAudioSettings(s => setAudioMuted(s.muted)), []);

  // Camera & AI detection state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const pendingStreamPromiseRef = useRef<Promise<MediaStream> | null>(null);
  const webcamSessionRef = useRef(0);
  const [streamActive, setStreamActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [targetConfidence, setTargetConfidence] = useState(0);
  const [handDetected, setHandDetected] = useState(false);
  const [confirmationProgress, setConfirmationProgress] = useState<{ count: number; required: number }>({
    count: 0,
    required: DEFAULT_CONFIRMATION_FRAMES,
  });
  const confirmationRef = useRef<SignConfirmationState>(createSignConfirmationState());
  const [inferenceError, setInferenceError] = useState<string | null>(null);
  const [detectionSuccess, setDetectionSuccess] = useState(false);
  const [showCameraHint, setShowCameraHint] = useState(true);
  const [showMobileCamModal, setShowMobileCamModal] = useState(false);
  const mobileCamTipAckedRef = useRef<boolean>((() => {
    try {
      return typeof window !== 'undefined' && sessionStorage.getItem(MOBILE_CAM_TIP_KEY) === '1';
    } catch {
      return false;
    }
  })());

  // Completion modal state
  const [isCompletedModalOpen, setIsCompletedModalOpen] = useState(false);
  const [earnedSummary, setEarnedSummary] = useState<CompletionReward | null>(null);
  const [practicedCharacterClasses, setPracticedCharacterClasses] = useState<string[]>([]);
  const [characterMasterySummary, setCharacterMasterySummary] = useState<{
    averageMastery: number;
    averageDelta: number;
  } | null>(null);

  const currentStep = steps[currentStepIndex];

  const triggerCorrectJuice = (
    sfxKind: 'correct' | 'cameraSuccess',
    character: 'rafael' | 'kana'
  ) => {
    const res = recordCorrectAnswer();
    sessionStatsRef.current.correctCount += 1;
    sessionStatsRef.current.maxSessionCombo = Math.max(
      sessionStatsRef.current.maxSessionCombo,
      res.combo
    );
    setBrokenComboNotice(null);

    playSfx(sfxKind, res.combo);

    const popId = Date.now() + Math.random();
    const popText = res.milestone?.bonusXp
      ? `🔥 ${res.combo}x KOMBO! +${res.milestone.bonusXp} XP`
      : res.combo >= 2
      ? `🔥 ${res.combo}x ${t('KOMBO!', 'COMBO!')}`
      : t('TEPAT! ✓', 'NICE! ✓');
    setFloatingPop({
      id: popId,
      text: popText,
      tone: res.combo >= 5 ? 'fire' : res.combo >= 3 ? 'gold' : 'blue',
    });
    scheduleJuiceTimer(() => {
      setFloatingPop(prev => (prev?.id === popId ? null : prev));
    }, 950);

    if (res.milestone) {
      playSfx('comboMilestone');
      if (res.milestone.tier === 'spark') {
        setComboToast({ milestone: res.milestone, character, bounceKey: Date.now() });
        scheduleJuiceTimer(() => {
          setComboToast(prev => (prev?.milestone.combo === res.milestone?.combo ? null : prev));
        }, 2800);
      } else {
        setComboToast(null);
        setComboSpotlight({ milestone: res.milestone, character, bounceKey: Date.now() });
        fireConfetti({
          particleCount: res.milestone.tier === 'legend' ? 95 : 65,
          spread: 75,
          origin: { y: 0.58 },
          colors: ['#FF9600', '#FFC800', '#1A8CFF', '#12B886'],
        });
      }
    }
  };

  const triggerWrongJuice = () => {
    const { brokenCombo } = recordWrongAnswer();
    sessionStatsRef.current.mistakes += 1;
    setComboToast(null);
    setBrokenComboNotice(brokenCombo >= 2 ? brokenCombo : null);
    playSfx(brokenCombo >= 2 ? 'comboBreak' : 'wrong');

    if (!prefersReducedMotion()) {
      setShakeActive(false);
      window.requestAnimationFrame(() => {
        setShakeActive(true);
        scheduleJuiceTimer(() => setShakeActive(false), 360);
      });
    }
  };

  // Animated XP count-up & level bar fill when completion modal opens
  useEffect(() => {
    if (!isCompletedModalOpen || !earnedSummary) return;

    if (prefersReducedMotion()) {
      setDisplayedXp(earnedSummary.xpEarned);
      setBarXp(earnedSummary.newXp);
      return;
    }

    setDisplayedXp(0);
    setBarXp(earnedSummary.previousXp);

    const total = earnedSummary.xpEarned;
    const stepsCount = Math.max(1, Math.min(20, total));
    let step = 0;
    const intervalId = window.setInterval(() => {
      step += 1;
      const ratio = step / stepsCount;
      // Ease-out quad for satisfying deceleration on final XP number
      const eased = 1 - (1 - ratio) * (1 - ratio);
      setDisplayedXp(Math.round(total * eased));
      if (step % 2 === 0 || step === stepsCount) {
        playSfx('xpTick', step);
      }
      if (step >= stepsCount) {
        window.clearInterval(intervalId);
        setDisplayedXp(total);
      }
    }, 34);

    const barTimer = window.setTimeout(() => {
      setBarXp(earnedSummary.newXp);
    }, 220);

    let levelUpTimer: number | undefined;
    if (earnedSummary.leveledUp) {
      levelUpTimer = window.setTimeout(() => {
        playSfx('levelUp');
        fireConfetti({
          particleCount: 90,
          spread: 85,
          origin: { y: 0.5 },
          colors: ['#FFC800', '#FF9600', '#1A8CFF', '#38D9A9'],
        });
      }, 480);
    }

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(barTimer);
      if (levelUpTimer !== undefined) window.clearTimeout(levelUpTimer);
    };
  }, [isCompletedModalOpen, earnedSummary]);

  // Adaptive vertical-layered background music (base layer on study/quiz, focus layer crossfaded in on camera)
  useEffect(() => {
    if (isCompletedModalOpen || !currentStep) {
      setAdaptiveMusic('off');
      return;
    }
    const isCamera = currentStep.type === 'camera' || currentStep.type === 'chained-camera';
    setAdaptiveMusic(isCamera ? 'camera' : 'study');
  }, [currentStep?.id, currentStep?.type, isCompletedModalOpen]);

  const activeChainedIndex =
    currentStep?.type === 'chained-camera' && chainedState
      ? Math.min(chainedState.activeSlotIndex, Math.max(0, chainedState.expectedSigns.length - 1))
      : 0;

  const activeTargetClass =
    currentStep?.type === 'chained-camera'
      ? (chainedState?.expectedSigns[activeChainedIndex] ?? currentStep.sign.roboflowClass)
      : (currentStep?.sign.roboflowClass ?? '');

  const activeTargetSign: SignData | undefined =
    currentStep?.type === 'chained-camera'
      ? (currentStep.sentenceSigns?.[activeChainedIndex] ??
        getSignByClass(activeTargetClass) ??
        currentStep.sign)
      : currentStep?.sign;

  const attachActiveStreamToVideo = () => {
    const stream = activeStreamRef.current;
    const video = videoRef.current;
    if (!stream || !video) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    video.muted = true;
    video.playsInline = true;
    const tryPlay = () => {
      void video.play().catch(() => {
        // Ignore transient play() abort when stream initializes
      });
    };
    video.onloadedmetadata = tryPlay;
    tryPlay();
  };

  // Stop camera tracks helper
  const stopWebcam = () => {
    webcamSessionRef.current += 1;
    pendingStreamPromiseRef.current = null;
    if (activeStreamRef.current) {
      activeStreamRef.current.getTracks().forEach(track => {
        track.onended = null;
        track.stop();
      });
      activeStreamRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => {
        track.onended = null;
        track.stop();
      });
      videoRef.current.srcObject = null;
    }
    setStreamActive(false);
    setCameraLoading(false);
  };

  // Clean up webcam, adaptive music, and timers on unmount
  useEffect(() => {
    return () => {
      stopWebcam();
      setAdaptiveMusic('off');
      if (slotFeedbackTimerRef.current !== null) {
        window.clearTimeout(slotFeedbackTimerRef.current);
      }
      juiceTimersRef.current.forEach(window.clearTimeout);
      juiceTimersRef.current = [];
    };
  }, []);

  // Ensure active stream is bound to <video> whenever a camera step renders
  useEffect(() => {
    if (
      streamActive &&
      (currentStep?.type === 'camera' || currentStep?.type === 'chained-camera')
    ) {
      attachActiveStreamToVideo();
    }
  }, [streamActive, currentStep?.id, currentStep?.type]);

  // Start webcam (callable synchronously from user click or automatically on camera step entry)
  const startWebcam = async (forceNewRequest = false) => {
    const existingStream = activeStreamRef.current;
    const hasLiveTrack = existingStream
      ?.getVideoTracks()
      .some(track => track.readyState === 'live');
    if (!forceNewRequest && hasLiveTrack && existingStream) {
      setCameraError(null);
      setCameraLoading(false);
      setStreamActive(true);
      attachActiveStreamToVideo();
      return;
    }

    if (!forceNewRequest && pendingStreamPromiseRef.current) {
      return;
    }

    if (activeStreamRef.current) {
      activeStreamRef.current.getTracks().forEach(track => {
        track.onended = null;
        track.stop();
      });
      activeStreamRef.current = null;
    }

    webcamSessionRef.current += 1;
    const sessionId = webcamSessionRef.current;

    setInferenceError(null);
    setCameraLoading(true);
    setCameraError(null);

    try {
      if (typeof window !== 'undefined' && !window.isSecureContext) {
        throw new Error(
          t(
            'Akses kamera membutuhkan HTTPS atau localhost (bukan alamat IP HTTP biasa).',
            'Camera access requires HTTPS or localhost (not a plain HTTP IP address).'
          )
        );
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error(
          t(
            'Peramban tidak mendukung atau memblokir akses kamera web.',
            'Browser does not support or blocked webcam access.'
          )
        );
      }

      const requestStream = async (): Promise<MediaStream> => {
        try {
          return await navigator.mediaDevices.getUserMedia({
            video: {
              width: { ideal: 640 },
              height: { ideal: 480 },
              facingMode: 'user',
            },
            audio: false,
          });
        } catch (firstErr: unknown) {
          const firstName = firstErr instanceof DOMException ? firstErr.name : '';
          if (firstName === 'NotAllowedError' || firstName === 'PermissionDeniedError') {
            throw firstErr;
          }
          return await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
      };

      const streamPromise = requestStream();
      pendingStreamPromiseRef.current = streamPromise;
      const stream = await streamPromise;

      if (pendingStreamPromiseRef.current === streamPromise) {
        pendingStreamPromiseRef.current = null;
      }

      if (sessionId !== webcamSessionRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }

      stream.getVideoTracks().forEach(track => {
        track.onended = () => {
          if (sessionId !== webcamSessionRef.current) return;
          stopWebcam();
          setCameraError(
            t(
              'Koneksi kamera terputus. Pastikan kamera terhubung lalu coba lagi.',
              'Camera stream ended unexpectedly. Check your camera connection and retry.'
            )
          );
        };
      });

      activeStreamRef.current = stream;
      setStreamActive(true);
      setCameraLoading(false);
      setCameraError(null);
      attachActiveStreamToVideo();
    } catch (err: unknown) {
      pendingStreamPromiseRef.current = null;
      if (sessionId !== webcamSessionRef.current) return;
      const errName = err instanceof DOMException ? err.name : '';
      let errorMsg: string;

      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        errorMsg = t(
          'Izin kamera ditolak atau diabaikan. Klik ikon kamera/gembok di address bar browser lalu pilih Izinkan (Allow).',
          'Camera permission was denied or dismissed. Click the camera/lock icon in your browser address bar and select Allow.'
        );
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        errorMsg = t(
          'Kamera tidak ditemukan pada perangkat ini.',
          'No camera device found on this device.'
        );
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        errorMsg = t(
          'Kamera sedang dipakai aplikasi lain. Tutup aplikasi kamera lain lalu coba lagi.',
          'Camera is currently used by another app. Close other camera apps and retry.'
        );
      } else {
        errorMsg =
          err instanceof Error
            ? err.message
            : t('Tidak dapat mengakses kamera web.', 'Unable to access webcam.');
      }

      setCameraError(errorMsg);
      setCameraLoading(false);
      setStreamActive(false);
    }
  };

  const enterCameraStep = () => {
    if (isMobileDevice() && !mobileCamTipAckedRef.current) {
      setShowMobileCamModal(true);
      return;
    }
    void startWebcam(false);
  };

  const acknowledgeMobileCamTip = (startCam = true) => {
    mobileCamTipAckedRef.current = true;
    try {
      sessionStorage.setItem(MOBILE_CAM_TIP_KEY, '1');
    } catch {
      // Ignore storage restrictions
    }
    setShowMobileCamModal(false);
    if (startCam) {
      void startWebcam(true);
    }
  };

  // Initialize or reset exercise state when currentStepIndex or step changes
  useEffect(() => {
    setSelectedOption(null);
    setSelectedWordIndices([]);
    setQuizChecked(false);
    setIsAnswerCorrect(false);
    setTargetConfidence(0);
    setHandDetected(false);
    setConfirmationProgress({ count: 0, required: DEFAULT_CONFIRMATION_FRAMES });
    confirmationRef.current = createSignConfirmationState();
    setInferenceError(null);
    setDetectionSuccess(false);
    setSlotFeedback(null);
    if (slotFeedbackTimerRef.current !== null) {
      window.clearTimeout(slotFeedbackTimerRef.current);
      slotFeedbackTimerRef.current = null;
    }

    if (currentStep?.type === 'chained-camera' && currentStep.sentence) {
      updateChainedState(createChainedCameraState(currentStep.sentence.signs));
      confirmationRef.current = createSignConfirmationState(currentStep.sentence.signs[0] ?? '');
    } else {
      updateChainedState(null);
      if (currentStep?.type === 'camera') {
        confirmationRef.current = createSignConfirmationState(currentStep.sign.roboflowClass);
      }
    }

    if (currentStep?.type === 'camera' || currentStep?.type === 'chained-camera') {
      enterCameraStep();
      return undefined;
    }

    setShowMobileCamModal(false);
    stopWebcam();
    return undefined;
  }, [currentStepIndex, currentStep?.id, currentStep?.type]);

  // Keyboard shortcut listener for Quiz options (1, 2, 3, 4) and Enter to check/advance
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isCompletedModalOpen || showMobileCamModal) return;

      if (comboSpotlight) {
        if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') {
          e.preventDefault();
          playSfx('click');
          setComboSpotlight(null);
        }
        return;
      }

      if (currentStep?.type === 'quiz' && !quizChecked && currentStep.options) {
        if (['1', '2', '3', '4'].includes(e.key)) {
          const index = parseInt(e.key, 10) - 1;
          if (index < currentStep.options.length) {
            playSfx('select');
            setSelectedOption(currentStep.options[index]);
          }
        }
      }

      if (e.key === 'Enter') {
        if (currentStep?.type === 'quiz') {
          if (!quizChecked && selectedOption) {
            handleCheckQuiz();
          } else if (quizChecked) {
            handleNextStep();
          }
        } else if (currentStep?.type === 'word-bank') {
          if (!quizChecked && selectedWordIndices.length > 0) {
            handleCheckWordBank();
          } else if (quizChecked && isAnswerCorrect) {
            handleNextStep();
          }
        } else if (currentStep?.type === 'study') {
          handleNextStep();
        } else if (
          (currentStep?.type === 'camera' || currentStep?.type === 'chained-camera') &&
          detectionSuccess
        ) {
          handleNextStep();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentStep, quizChecked, isAnswerCorrect, selectedOption, selectedWordIndices, detectionSuccess, isCompletedModalOpen, comboSpotlight, showMobileCamModal]);

  // Apply detection predictions to UI state for single-sign camera or chained-camera
  const applyDetectionResponse = (preds: RoboflowPrediction[], handOk: boolean): boolean => {
    if (!currentStep) return false;
    setInferenceError(null);
    setHandDetected(handOk);

    if (currentStep.type === 'chained-camera') {
      const prevState = chainedStateRef.current;
      if (!prevState || prevState.completed) return true;

      const expectedSign = prevState.expectedSigns[prevState.activeSlotIndex];
      const confirm = stepSignConfirmation(confirmationRef.current, {
        targetClass: expectedSign,
        predictions: preds,
        threshold: TARGET_CONFIDENCE_THRESHOLD,
        handDetected: handOk,
      });
      confirmationRef.current = confirm.state;
      setTargetConfidence(confirm.frameConfidence);
      setConfirmationProgress({ count: confirm.matchCount, required: confirm.requiredFrames });

      if (confirm.confirmed) {
        const { state: nextState, advanced, matchedSign } = advanceChainedCamera(
          prevState,
          preds,
          TARGET_CONFIDENCE_THRESHOLD
        );

        if (advanced) {
          updateChainedState(nextState);
          const nextExpected = nextState.expectedSigns[nextState.activeSlotIndex] ?? '';
          confirmationRef.current = createSignConfirmationState(nextExpected);
          setConfirmationProgress({ count: 0, required: DEFAULT_CONFIRMATION_FRAMES });
          if (nextState.completed) {
            setTargetConfidence(1);
            setDetectionSuccess(true);
            triggerCorrectJuice('cameraSuccess', getCharacterForSign(currentStep.sign));
            stopWebcam();
            return true;
          }
          triggerSlotFeedback(matchedSign || expectedSign);
          setTargetConfidence(0);
        }
      }
      return false;
    }

    const targetClass = currentStep.sign.roboflowClass;
    const confirm = stepSignConfirmation(confirmationRef.current, {
      targetClass,
      predictions: preds,
      threshold: TARGET_CONFIDENCE_THRESHOLD,
      handDetected: handOk,
    });
    confirmationRef.current = confirm.state;
    setTargetConfidence(confirm.frameConfidence);
    setConfirmationProgress({ count: confirm.matchCount, required: confirm.requiredFrames });

    if (confirm.confirmed) {
      setDetectionSuccess(true);
      triggerCorrectJuice('cameraSuccess', getCharacterForSign(currentStep.sign));
      return true;
    }
    return false;
  };

  // Preload active category model in background
  useEffect(() => {
    if (!currentStep) return;
    const categoryToLoad =
      currentStep.type === 'chained-camera' ? 'kata' : currentStep.sign.modelCategory;
    void preloadPatuliModel(categoryToLoad).catch(() => {
      // Handled during inference call if loading fails
    });
  }, [currentStep]);

  // Sequential real-time inference loop for active webcam detection (no overlapping requests)
  useEffect(() => {
    const isCameraStep =
      currentStep?.type === 'camera' || currentStep?.type === 'chained-camera';
    if (!streamActive || !isCameraStep || detectionSuccess) {
      return;
    }

    let cancelled = false;
    let timerId: number | undefined;

    const scanFrame = async () => {
      if (cancelled) return;
      if (!videoRef.current || !canvasRef.current || videoRef.current.readyState < 2) {
        timerId = window.setTimeout(scanFrame, 120);
        return;
      }

      const frame = captureVideoFrame(videoRef.current, canvasRef.current);
      if (!frame) {
        timerId = window.setTimeout(scanFrame, 120);
        return;
      }

      const isChained = currentStep.type === 'chained-camera';
      const slotIndexForFrame = isChained ? chainedStateRef.current?.activeSlotIndex : undefined;
      const targetSignForFrame = isChained
        ? (slotIndexForFrame !== undefined
            ? chainedStateRef.current?.expectedSigns[slotIndexForFrame]
            : undefined)
        : currentStep.sign.roboflowClass;

      if (!targetSignForFrame) {
        return;
      }

      const modelCategoryForFrame = isChained ? 'kata' : currentStep.sign.modelCategory;

      try {
        const result = await detectPatuliSignFromCanvas(
          frame.canvas,
          modelCategoryForFrame,
          targetSignForFrame,
          false
        );
        if (cancelled) return;

        const preds = Array.isArray(result.predictions) ? result.predictions : [];
        const handOk = result.handDetected !== false && (result.handDetected === true || preds.length > 0);
        const stepCompleted = applyDetectionResponse(preds, handOk);

        if (isChained) {
          const latest = chainedStateRef.current;
          if (!latest || latest.completed || stepCompleted) {
            return;
          }
          const movedSlot = latest.activeSlotIndex !== slotIndexForFrame;
          timerId = window.setTimeout(scanFrame, movedSlot ? 450 : 25);
        } else {
          if (stepCompleted) {
            return;
          }
          timerId = window.setTimeout(scanFrame, 25);
        }
      } catch (err) {
        if (cancelled || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        setInferenceError(
          t(
            'Gagal memproses kamera. Pastikan pencahayaan cukup lalu coba lagi.',
            'Unable to process camera frame. Check your lighting and try again.'
          )
        );
        timerId = window.setTimeout(scanFrame, 1000);
      }
    };

    timerId = window.setTimeout(scanFrame, 80);

    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [streamActive, currentStep, detectionSuccess]);

  // Advance to next step or complete lesson / character practice
  const handleNextStep = () => {
    setComboSpotlight(null);
    setBrokenComboNotice(null);

    if (currentStepIndex + 1 < steps.length) {
      playSfx('step');
      const nextStep = steps[currentStepIndex + 1];
      setSelectedOption(null);
      setSelectedWordIndices([]);
      setQuizChecked(false);
      setIsAnswerCorrect(false);
      setTargetConfidence(0);
      setHandDetected(false);
      setConfirmationProgress({ count: 0, required: DEFAULT_CONFIRMATION_FRAMES });
      confirmationRef.current = createSignConfirmationState(
        nextStep?.type === 'chained-camera' && nextStep.sentence
          ? (nextStep.sentence.signs[0] ?? '')
          : nextStep?.type === 'camera'
          ? nextStep.sign.roboflowClass
          : ''
      );
      setInferenceError(null);
      setDetectionSuccess(false);
      updateChainedState(
        nextStep?.type === 'chained-camera' && nextStep.sentence
          ? createChainedCameraState(nextStep.sentence.signs)
          : null
      );
      if (nextStep && (nextStep.type === 'camera' || nextStep.type === 'chained-camera')) {
        enterCameraStep();
      }
      setCurrentStepIndex(prev => prev + 1);
    } else {
      stopWebcam();
      playSfx('complete');
      const statsSnapshot = { ...sessionStatsRef.current };
      if (isCharacterPractice) {
        const practicedClasses = Array.from(new Set(steps.map(s => s.sign.roboflowClass)));
        const beforeMasteries = practicedClasses.map(cls => getCharacterMastery(cls));
        const afterMasteries = beforeMasteries.map(m => Math.max(0, Math.min(100, m + 34)));
        const totalDelta = afterMasteries.reduce(
          (acc, after, idx) => acc + (after - beforeMasteries[idx]),
          0
        );
        const totalAfter = afterMasteries.reduce((acc, after) => acc + after, 0);
        const averageDelta =
          practicedClasses.length > 0 ? Math.round(totalDelta / practicedClasses.length) : 0;
        const averageMastery =
          practicedClasses.length > 0 ? Math.round(totalAfter / practicedClasses.length) : 0;

        const summary = completePracticeSession(practicedClasses, statsSnapshot);
        setEarnedSummary(summary);
        setPracticedCharacterClasses(practicedClasses);
        setCharacterMasterySummary({ averageMastery, averageDelta });
      } else if (levelId) {
        const summary = completeLevel(levelId, statsSnapshot);
        setEarnedSummary(summary);
      }
      setIsCompletedModalOpen(true);
      fireConfetti({
        particleCount: 85,
        spread: 72,
        origin: { y: 0.6 },
        colors: ['#1A8CFF', '#3B5BDB', '#FFC800', '#12B886', '#FF9600'],
      });
    }
  };

  const handleSkipGradedStep = () => {
    sessionStatsRef.current.skippedCount += 1;
    handleNextStep();
  };

  const handleCheckQuiz = () => {
    if (!selectedOption || !currentStep || currentStep.correctOptionIndex === undefined) return;
    const correctWord = currentStep.options?.[currentStep.correctOptionIndex];
    const isCorrect = selectedOption === correctWord;
    setIsAnswerCorrect(isCorrect);
    setQuizChecked(true);
    if (isCorrect) {
      triggerCorrectJuice('correct', getCharacterForSign(currentStep.sign));
    } else {
      triggerWrongJuice();
    }
  };

  const handleCheckWordBank = () => {
    if (!currentStep || !currentStep.sentence || !currentStep.wordBankOptions) return;
    const selectedSigns = selectedWordIndices
      .map(idx => currentStep.wordBankOptions?.[idx])
      .filter((w): w is string => Boolean(w));
    const isCorrect = gradeWordBankSelection(selectedSigns, currentStep.sentence.signs);
    setIsAnswerCorrect(isCorrect);
    setQuizChecked(true);
    if (isCorrect) {
      triggerCorrectJuice('correct', getCharacterForSign(currentStep.sign));
    } else {
      triggerWrongJuice();
    }
  };

  const handleRetryWordBank = () => {
    setSelectedWordIndices([]);
    setQuizChecked(false);
    setIsAnswerCorrect(false);
    setBrokenComboNotice(null);
  };

  if ((!isCharacterPractice && !levelInfo) || steps.length === 0) {
    return (
      <div className="min-h-screen bg-white dark:bg-[#0F172A] flex flex-col items-center justify-center p-4 transition-colors duration-200">
        <p className="text-base font-black text-[#1E293B] dark:text-[#F8FAFC]">
          {isCharacterPractice
            ? t('Latihan karakter tidak ditemukan.', 'Character practice not found.')
            : t('Level tidak ditemukan.', 'Level not found.')}
        </p>
        <div className="mt-4">
          <DuoButton variant="blue" size="md" onClick={() => navigate(exitRoute)}>
            {isCharacterPractice
              ? t('KEMBALI KE HURUF & ANGKA', 'BACK TO CHARACTERS')
              : t('KEMBALI KE BELAJAR', 'BACK TO LEARN')}
          </DuoButton>
        </div>
      </div>
    );
  }

  const progressPercent = Math.round(((currentStepIndex + 1) / steps.length) * 100);
  const isComboWarm = currentCombo >= 3 && currentCombo < 5;
  const isComboBlazing = currentCombo >= 5;
  const completionMascot: 'rafael' | 'kana' = currentStep
    ? getCharacterForSign(currentStep.sign)
    : 'rafael';

  return (
    <div className="h-[100dvh] flex flex-col justify-between bg-white dark:bg-[#0F172A] overflow-x-clip overflow-y-hidden select-none transition-colors duration-200 relative">
      {/* 1. TOP PROGRESS BAR HEADER (max-w-4xl mx-auto) */}
      <header className="max-w-4xl w-full mx-auto px-3.5 sm:px-6 pt-3.5 sm:pt-6 pb-2 flex items-center gap-2 sm:gap-4 shrink-0 relative z-20">
        <button
          type="button"
          onClick={() => {
            playSfx('click');
            stopWebcam();
            navigate(exitRoute);
          }}
          className="p-1.5 text-[#94A3B8] dark:text-[#64748B] hover:text-[#64748B] dark:hover:text-[#F8FAFC] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A8CFF] rounded-xl shrink-0"
          aria-label={t('Keluar dari sesi latihan', 'Exit practice session')}
        >
          <X size={24} weight="bold" />
        </button>

        {/* Dynamic Combo-Heated Progress Bar */}
        <div
          className={`flex-1 min-w-[48px] h-3.5 sm:h-4 bg-[#E2E8F0] dark:bg-[#1E293B] rounded-full overflow-hidden p-0.5 relative transition-shadow duration-300 ${
            isComboBlazing
              ? 'ring-2 ring-[#FF9600]/45 shadow-[0_0_16px_rgba(255,150,0,0.45)]'
              : isComboWarm
              ? 'ring-2 ring-[#FFC800]/35 shadow-[0_0_12px_rgba(255,200,0,0.35)]'
              : ''
          }`}
        >
          <div
            className={`h-full rounded-full transition-all duration-500 ease-out relative overflow-hidden ${
              isComboBlazing
                ? 'bg-gradient-to-r from-[#FF9600] via-[#FFC800] to-[#FF6B00]'
                : isComboWarm
                ? 'bg-gradient-to-r from-[#1A8CFF] via-[#38BDF8] to-[#FFC800]'
                : 'bg-[#1A8CFF]'
            }`}
            style={{ width: `${progressPercent}%` }}
          >
            {/* White shine highlight bar */}
            <div className="h-1.5 bg-white/30 rounded-full mx-2 mt-0.5" />
            {(isComboWarm || isComboBlazing) && (
              <div className="pointer-events-none absolute inset-y-0 w-12 bg-gradient-to-r from-transparent via-white/45 to-transparent animate-progress-shimmer" />
            )}
          </div>
        </div>

        {/* Live Combo Pill with Squash-and-Stretch Pop */}
        <AnimatePresence mode="popLayout">
          {currentCombo >= 1 && (
            <motion.div
              key={`combo-${currentCombo}`}
              data-testid="lesson-combo-badge"
              initial={{ scale: 0.72, y: 2 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.7, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 560, damping: 18 }}
              title={t(`Rekor kombo terbaik: ${bestCombo}x`, `All-time best combo: ${bestCombo}x`)}
              aria-label={t(`Kombo ${currentCombo} kali berturut-turut`, `${currentCombo}x answer combo`)}
              className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-xl border-2 font-black text-xs sm:text-sm flex items-center gap-1 shrink-0 ${
                isComboBlazing
                  ? 'bg-[#FFF3E0] dark:bg-[#FF9600]/20 border-[#FF9600] text-[#E65100] dark:text-[#FFB74D] shadow-[0_2px_0_#CC7800]'
                  : isComboWarm
                  ? 'bg-[#FFF8DB] dark:bg-[#FFC800]/20 border-[#FFC800] text-[#9A5B00] dark:text-[#FFD43B] shadow-[0_2px_0_#E5B400]'
                  : 'bg-[#E6F3FF] dark:bg-[#1A8CFF]/15 border-[#1A8CFF] text-[#0066CC] dark:text-[#60B2FF]'
              }`}
            >
              <Flame
                size={15}
                weight="fill"
                className={
                  isComboBlazing
                    ? 'text-[#FF6B00]'
                    : isComboWarm
                    ? 'text-[#FF9600]'
                    : 'text-[#1A8CFF]'
                }
              />
              <span>{currentCombo}x</span>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => toggleAudioMute()}
          aria-label={audioMuted ? t('Nyalakan suara', 'Unmute audio') : t('Bisukan suara', 'Mute audio')}
          className="p-2 rounded-xl border-2 border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#1E293B] text-[#64748B] dark:text-[#94A3B8] hover:text-[#1A8CFF] dark:hover:text-[#60B2FF] transition-colors cursor-pointer shrink-0"
        >
          {audioMuted ? <SpeakerSlash size={18} weight="bold" /> : <SpeakerHigh size={18} weight="fill" />}
        </button>

        <div className="shrink-0">
          <ThemeToggle compact />
        </div>

        {/* Transient Floating Feedback Pop (+Combo / +Bonus XP) */}
        <AnimatePresence>
          {floatingPop && (
            <motion.div
              key={floatingPop.id}
              initial={{ opacity: 0, y: 10, scale: 0.78 }}
              animate={{ opacity: 1, y: -2, scale: 1.02 }}
              exit={{ opacity: 0, y: -18, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 460, damping: 24 }}
              className={`pointer-events-none absolute -bottom-7 left-1/2 -translate-x-1/2 px-3 py-0.5 sm:px-3.5 sm:py-1 rounded-full font-black text-[11px] sm:text-xs tracking-wide border-2 shadow-md whitespace-nowrap max-w-[calc(100vw-2rem)] truncate ${
                floatingPop.tone === 'fire'
                  ? 'bg-[#FF9600] border-[#CC7800] text-white'
                  : floatingPop.tone === 'gold'
                  ? 'bg-[#FFC800] border-[#E5B400] text-[#1E293B]'
                  : 'bg-[#12B886] border-[#0CA678] text-white'
              }`}
            >
              {floatingPop.text}
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Non-blocking 3x Mascot Cheer Toast */}
      <AnimatePresence>
        {comboToast && !comboSpotlight && (
          <motion.div
            key={`toast-${comboToast.milestone.combo}-${comboToast.bounceKey}`}
            data-testid="mascot-combo-toast"
            initial={{ opacity: 0, y: -14, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 480, damping: 26 }}
            className="pointer-events-none fixed top-14 sm:top-20 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] max-w-[340px] sm:max-w-sm"
          >
            <div className="bg-white dark:bg-[#1E293B] border-2 border-[#FFC800] shadow-[0_6px_0_#E5B400] rounded-2xl px-3 sm:px-4 py-2 sm:py-2.5 flex items-center gap-2.5 sm:gap-3">
              <div className="shrink-0">
                <Mascot
                  directions={
                    comboToast.character === 'rafael'
                      ? '/mascots/rafael-directions.webp'
                      : '/mascots/kana-directions.webp'
                  }
                  reactions={
                    comboToast.character === 'rafael'
                      ? '/mascots/rafael-reactions.webp'
                      : '/mascots/kana-reactions.webp'
                  }
                  size={52}
                  label={comboToast.character === 'rafael' ? 'Rafael' : 'Kana'}
                  forcedReaction={comboToast.milestone.reaction}
                  bounceKey={comboToast.bounceKey}
                />
              </div>
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-[#B58100] dark:text-[#FFD43B]">
                  <Sparkle size={13} weight="fill" className="shrink-0" />
                  <span className="truncate">
                    {language === 'en' ? comboToast.milestone.titleEn : comboToast.milestone.titleId}
                  </span>
                </span>
                <p className="text-xs font-extrabold text-[#1E293B] dark:text-[#F8FAFC] leading-snug mt-0.5 break-words">
                  {language === 'en' ? comboToast.milestone.subtitleEn : comboToast.milestone.subtitleId}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Duolingo-Style 5x / 10x+ Mascot Celebration Spotlight */}
      <AnimatePresence>
        {comboSpotlight && (
          <motion.div
            key={`spotlight-${comboSpotlight.milestone.combo}`}
            data-testid="mascot-combo-spotlight"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              playSfx('click');
              setComboSpotlight(null);
            }}
            className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4 bg-black/45 dark:bg-black/65 backdrop-blur-[2px]"
            role="status"
            aria-live="polite"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.84, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 10 }}
              transition={{ type: 'spring', stiffness: 460, damping: 24 }}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-[340px] sm:max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto bg-white dark:bg-[#1E293B] rounded-3xl border-4 border-[#FF9600] shadow-[0_8px_0_#CC7800] p-4 sm:p-6 text-center space-y-3 sm:space-y-4"
            >
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF3E0] dark:bg-[#FF9600]/20 border-2 border-[#FF9600] text-[#E65100] dark:text-[#FFB74D] font-black text-xs uppercase tracking-wider">
                <Flame size={15} weight="fill" className="text-[#FF6B00] shrink-0" />
                <span>
                  {comboSpotlight.milestone.combo}x {t('BERUNTUN!', 'IN A ROW!')}
                </span>
              </div>

              <div className="flex justify-center py-0.5">
                <Mascot
                  directions={
                    comboSpotlight.character === 'rafael'
                      ? '/mascots/rafael-directions.webp'
                      : '/mascots/kana-directions.webp'
                  }
                  reactions={
                    comboSpotlight.character === 'rafael'
                      ? '/mascots/rafael-reactions.webp'
                      : '/mascots/kana-reactions.webp'
                  }
                  size={112}
                  label={comboSpotlight.character === 'rafael' ? 'Rafael' : 'Kana'}
                  forcedReaction={comboSpotlight.milestone.reaction}
                  bounceKey={comboSpotlight.bounceKey}
                />
              </div>

              {/* Speech Bubble from Mascot */}
              <div className="relative bg-[#FFF8DB] dark:bg-[#162032] border-2 border-[#FFC800] rounded-2xl p-3.5 sm:p-4 space-y-1.5">
                <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-4 h-4 bg-[#FFF8DB] dark:bg-[#162032] border-t-2 border-l-2 border-[#FFC800] rotate-45" />
                <h3 className="font-black text-xl sm:text-2xl text-[#1E293B] dark:text-[#F8FAFC] leading-tight">
                  {language === 'en'
                    ? comboSpotlight.milestone.titleEn
                    : comboSpotlight.milestone.titleId}
                </h3>
                <p className="text-xs sm:text-sm font-extrabold text-[#64748B] dark:text-[#94A3B8] leading-snug">
                  {language === 'en'
                    ? comboSpotlight.milestone.subtitleEn
                    : comboSpotlight.milestone.subtitleId}
                </p>
                {comboSpotlight.milestone.bonusXp > 0 && (
                  <div className="pt-1">
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-[#1A8CFF] text-white font-black text-xs shadow-[0_2px_0_#0066CC]">
                      <Lightning size={14} weight="fill" />
                      +{comboSpotlight.milestone.bonusXp} XP BONUS!
                    </span>
                  </div>
                )}
              </div>

              <DuoButton
                variant="gold"
                size="md"
                fullWidth
                onClick={() => setComboSpotlight(null)}
              >
                {t('GAS LANJUT!', 'KEEP GOING!')}
              </DuoButton>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. CENTER INTERACTIVE STAGE (max-w-2xl mx-auto) */}
      <main className="flex-1 min-h-0 max-w-2xl w-full mx-auto px-4 sm:px-6 py-3 sm:py-4 flex flex-col overflow-y-auto overflow-x-clip">
        {currentStep && (
          <div className={`w-full my-auto ${shakeActive ? 'animate-shake' : ''}`}>
            {/* STAGE 1: SIGN STUDY INTRODUCTION */}
            {currentStep.type === 'study' && (
              <div className="space-y-4 sm:space-y-6 text-center animate-fadeIn">
                <div>
                  <span className="bg-[#E6F3FF] dark:bg-[#1A8CFF]/15 text-[#0066CC] dark:text-[#60B2FF] border-2 border-[#1A8CFF] px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-xl font-black text-xs uppercase tracking-wider inline-block">
                    {isCharacterPractice
                      ? characterCategory === 'abjad'
                        ? t('KARAKTER ABJAD', 'ALPHABET CHARACTER')
                        : t('KARAKTER ANGKA', 'NUMBER CHARACTER')
                      : t('ISYARAT BARU', 'NEW SIGN')}
                  </span>
                  <h1 className="text-2xl sm:text-4xl font-black text-[#1E293B] dark:text-[#F8FAFC] mt-2 leading-tight">
                    {formatSignLabel(currentStep.sign, language)}
                  </h1>
                </div>

                {/* Gesture Illustration Card */}
                <div className="flex justify-center">
                  <div className="p-3 sm:p-4 bg-[#F8FAFC] dark:bg-[#1E293B] border-2 border-[#E2E8F0] dark:border-[#334155] rounded-3xl shadow-[0_4px_0_#CBD5E1] dark:shadow-[0_4px_0_#070B14] flex flex-col items-center gap-3 w-full max-w-sm">
                    <ChibiSignDemonstrator
                      character={getCharacterForSign(currentStep.sign)}
                      signClass={currentStep.sign.roboflowClass}
                      size="lg"
                    />
                  </div>
                </div>

                {/* Speech-Bubble Hint Box with top triangle */}
                <div className="relative bg-white dark:bg-[#1E293B] border-2 border-[#E2E8F0] dark:border-[#334155] rounded-2xl p-4 sm:p-5 shadow-[0_4px_0_#CBD5E1] dark:shadow-[0_4px_0_#070B14] text-left max-w-lg mx-auto">
                  <div className="absolute -top-2.5 left-8 w-4 h-4 bg-white dark:bg-[#1E293B] border-t-2 border-l-2 border-[#E2E8F0] dark:border-[#334155] rotate-45" />
                  <span className="text-[11px] font-black text-[#94A3B8] dark:text-[#64748B] uppercase tracking-wider block mb-1">
                    {t('PANDUAN GERAKAN:', 'GESTURE GUIDE:')}
                  </span>
                  <p className="text-sm sm:text-base font-extrabold text-[#1E293B] dark:text-[#F8FAFC] leading-relaxed">
                    {language === 'en' ? currentStep.sign.hintEn : currentStep.sign.hintId}
                  </p>
                  {currentStep.sign.scenarioId && (
                    <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mt-2 pt-2 border-t border-[#E2E8F0] dark:border-[#334155]">
                      <span className="font-black text-[#1E293B] dark:text-[#F8FAFC]">
                        {t('Konteks: ', 'Context: ')}
                      </span>
                      {language === 'en'
                        ? currentStep.sign.scenarioEn
                        : currentStep.sign.scenarioId}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* STAGE 2: MULTIPLE CHOICE QUIZ */}
            {currentStep.type === 'quiz' && (
              <div className="space-y-4 sm:space-y-6 animate-fadeIn">
                <div>
                  <h2 className="text-xl sm:text-3xl font-black text-[#1E293B] dark:text-[#F8FAFC] leading-tight">
                    {t('Pilih arti atau isyarat yang tepat', 'Select the correct sign or meaning')}
                  </h2>
                </div>

                {/* Prompt Question Box */}
                <div className="flex items-center gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-2xl border-2 border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#1E293B]">
                  <ChibiSignDemonstrator
                    character={getCharacterForSign(currentStep.sign)}
                    signClass={currentStep.sign.roboflowClass}
                    size="sm"
                    className="shrink-0"
                    ariaLabel={t(
                      `Demonstrasi isyarat BISINDO oleh ${getCharacterForSign(currentStep.sign) === 'rafael' ? 'Rafael' : 'Kana'}`,
                      `BISINDO sign demonstration by ${getCharacterForSign(currentStep.sign) === 'rafael' ? 'Rafael' : 'Kana'}`
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] font-black uppercase text-[#94A3B8] dark:text-[#64748B] tracking-wide block">
                      {t('SKENARIO PENGGUNAAN', 'SITUATION')}
                    </span>
                    <p className="text-sm sm:text-base font-black text-[#1E293B] dark:text-[#F8FAFC] mt-0.5 break-words">
                      {language === 'en' ? currentStep.questionEn : currentStep.questionId}
                    </p>
                  </div>
                </div>

                {/* 2x2 Grid of Tactile Option Cards with keyboard badges (1, 2, 3, 4) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5 pt-1">
                  {currentStep.options?.map((option, idx) => {
                    const isSelected = selectedOption === option;
                    let status: 'default' | 'selected' | 'correct' | 'wrong' = 'default';

                    if (quizChecked) {
                      const isCorrectAnswer =
                        idx === currentStep.correctOptionIndex;
                      if (isCorrectAnswer) {
                        status = 'correct';
                      } else if (isSelected) {
                        status = 'wrong';
                      }
                    } else if (isSelected) {
                      status = 'selected';
                    }

                    return (
                      <DuoCard
                        key={option}
                        shortcutNumber={idx + 1}
                        status={status}
                        disabled={quizChecked}
                        onClick={() => setSelectedOption(option)}
                        className="text-sm sm:text-base font-black py-3.5 sm:py-4"
                      >
                        <span>{option}</span>
                      </DuoCard>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STAGE 2B: WORD-BANK SENTENCE QUIZ */}
            {currentStep.type === 'word-bank' && currentStep.sentence && (
              <div className="space-y-3.5 sm:space-y-4 animate-fadeIn">
                <div>
                  <span className="bg-[#E6F3FF] dark:bg-[#1A8CFF]/15 text-[#0066CC] dark:text-[#60B2FF] border-2 border-[#1A8CFF] px-3 py-1 rounded-xl font-black text-xs uppercase tracking-wider inline-block">
                    {t('SUSUN KALIMAT BISINDO', 'BUILD THE SENTENCE')}
                  </span>
                  <h2 className="text-xl sm:text-3xl font-black text-[#1E293B] dark:text-[#F8FAFC] mt-1.5 leading-tight">
                    {t('Susun urutan isyarat yang diperagakan', 'Arrange the demonstrated signs in order')}
                  </h2>
                </div>

                {/* Sequential Demonstrator */}
                <SentenceSignDemonstrator
                  character={getCharacterForSign(currentStep.sign)}
                  signs={currentStep.sentenceSigns ?? []}
                  size="md"
                  hideLabels={true}
                  className="max-w-md mx-auto w-full"
                />

                {/* Selected Answer Tray */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                      {t('JAWABAN KAMU', 'YOUR SEQUENCE')}
                    </span>
                    {selectedWordIndices.length > 0 && !quizChecked && (
                      <button
                        type="button"
                        onClick={() => {
                          playSfx('click');
                          setSelectedWordIndices([]);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-extrabold text-[#64748B] dark:text-[#94A3B8] hover:text-[#EA2B2B] transition-colors cursor-pointer"
                      >
                        <Trash size={14} weight="bold" />
                        <span>{t('Bersihkan', 'Clear')}</span>
                      </button>
                    )}
                  </div>

                  <div
                    data-testid="word-bank-answer-tray"
                    className={`min-h-[64px] p-3 rounded-2xl border-2 flex flex-wrap items-center gap-2 transition-colors ${
                      quizChecked && isAnswerCorrect
                        ? 'bg-[#E6FCF5] dark:bg-[#0B2B23] border-[#12B886]'
                        : quizChecked && !isAnswerCorrect
                        ? 'bg-[#FFDFE0] dark:bg-[#2F1519] border-[#FF4B4B]'
                        : 'bg-[#F8FAFC] dark:bg-[#162032] border-dashed border-[#CBD5E1] dark:border-[#334155]'
                    }`}
                  >
                    {selectedWordIndices.length === 0 ? (
                      <span className="text-xs font-bold text-[#94A3B8] dark:text-[#64748B] px-1">
                        {t(
                          'Ketuk kartu kata di bawah sesuai urutan isyarat...',
                          'Tap word chips below in the sign order...'
                        )}
                      </span>
                    ) : (
                      selectedWordIndices.map((optIdx, trayPos) => {
                        const word = currentStep.wordBankOptions?.[optIdx] ?? '';
                        return (
                          <button
                            key={`selected-${optIdx}-${trayPos}`}
                            type="button"
                            data-testid={`word-bank-selected-${trayPos}`}
                            disabled={quizChecked}
                            onClick={() => {
                              playSfx('select');
                              setSelectedWordIndices(prev => prev.filter((_, i) => i !== trayPos));
                            }}
                            className={`px-3.5 py-2 rounded-xl font-black text-sm border-2 transition-all ${
                              quizChecked && isAnswerCorrect
                                ? 'bg-white dark:bg-[#0F172A] text-[#0CA678] dark:text-[#38D9A9] border-[#12B886] shadow-[0_3px_0_#0CA678]'
                                : quizChecked && !isAnswerCorrect
                                ? 'bg-white dark:bg-[#0F172A] text-[#EA2B2B] dark:text-[#FF8787] border-[#FF4B4B] shadow-[0_3px_0_#EA2B2B]'
                                : 'bg-[#E6F3FF] dark:bg-[#1A8CFF]/20 text-[#0066CC] dark:text-[#60B2FF] border-[#1A8CFF] shadow-[0_3px_0_#1A8CFF] hover:brightness-95 active:translate-y-[2px] cursor-pointer'
                            }`}
                          >
                            <span className="opacity-60 mr-1.5 text-xs">{trayPos + 1}.</span>
                            {word}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Available Word Bank Chips */}
                <div
                  data-testid="word-bank-options"
                  className="flex flex-wrap items-center justify-center gap-2.5 pt-1"
                >
                  {currentStep.wordBankOptions?.map((word, idx) => {
                    const isUsed = selectedWordIndices.includes(idx);
                    return (
                      <button
                        key={`bank-${word}-${idx}`}
                        type="button"
                        data-testid={`word-bank-option-${idx}`}
                        disabled={isUsed || quizChecked}
                        onClick={() => {
                          playSfx('select');
                          setSelectedWordIndices(prev => [...prev, idx]);
                        }}
                        className={`px-4 py-2.5 rounded-2xl font-black text-sm border-2 transition-all ${
                          isUsed
                            ? 'bg-[#E2E8F0] dark:bg-[#1E293B] text-transparent border-[#CBD5E1] dark:border-[#334155] shadow-none cursor-default select-none'
                            : quizChecked
                            ? 'bg-white dark:bg-[#1E293B] text-[#94A3B8] dark:text-[#64748B] border-[#E2E8F0] dark:border-[#334155] cursor-not-allowed'
                            : 'bg-white dark:bg-[#1E293B] text-[#1E293B] dark:text-[#F8FAFC] border-[#E2E8F0] dark:border-[#334155] shadow-[0_4px_0_#CBD5E1] dark:shadow-[0_4px_0_#070B14] hover:border-[#1A8CFF] active:translate-y-[3px] active:shadow-none cursor-pointer'
                        }`}
                      >
                        {word}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STAGE 3: LIVE CAMERA PRACTICE (SINGLE SIGN OR CHAINED SENTENCE) */}
            {(currentStep.type === 'camera' || currentStep.type === 'chained-camera') && activeTargetSign && (
              <div className="space-y-3 sm:space-y-4 animate-fadeIn">
                {/* Header Challenge */}
                <div className="flex items-start sm:items-center justify-between gap-2.5 sm:gap-3 flex-wrap">
                  <div className="min-w-0 flex-1">
                    <span className="bg-[#FFF8DB] dark:bg-[#FFC800]/15 text-[#E5B400] dark:text-[#FFD43B] border-2 border-[#FFC800] px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-xl font-black text-[11px] sm:text-xs uppercase tracking-wider inline-block">
                      {currentStep.type === 'chained-camera'
                        ? t('PRAKTIK KALIMAT BERURUTAN', 'CHAINED SENTENCE PRACTICE')
                        : t('PRAKTIK KAMERA LANGSUNG', 'LIVE CAMERA PRACTICE')}
                    </span>
                    <h2 className="text-xl sm:text-3xl font-black text-[#1E293B] dark:text-[#F8FAFC] mt-1 leading-tight break-words">
                      {currentStep.type === 'chained-camera' ? (
                        <>
                          {detectionSuccess ? (
                            <span className="text-[#0CA678] dark:text-[#38D9A9]">
                              {t('Semua isyarat kalimat selesai!', 'All sentence signs completed!')}
                            </span>
                          ) : (
                            <>
                              {t(`Isyarat #${activeChainedIndex + 1}:`, `Sign #${activeChainedIndex + 1}:`)}{' '}
                              <span className="text-[#1A8CFF] dark:text-[#60B2FF]">
                                {formatSignLabel(activeTargetSign, language)}
                              </span>
                            </>
                          )}
                        </>
                      ) : (
                        <>
                          {t('Peragakan isyarat:', 'Perform sign:')}{' '}
                          <span className="text-[#1A8CFF] dark:text-[#60B2FF]">
                            {formatSignLabel(activeTargetSign, language)}
                          </span>
                        </>
                      )}
                    </h2>
                    {currentStep.type === 'chained-camera' && currentStep.sentence && (
                      <p className="text-xs font-extrabold text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                        {t('Arti:', 'Meaning:')}{' '}
                        "{language === 'en' ? currentStep.sentence.meaningEn : currentStep.sentence.meaningId}"
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowCameraHint(prev => !prev)}
                    className="p-2 rounded-xl text-[#1A8CFF] dark:text-[#60B2FF] bg-[#E6F3FF] dark:bg-[#1A8CFF]/15 border-2 border-[#1A8CFF] font-black text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Info size={16} weight="bold" className="shrink-0" />
                    <span>{showCameraHint ? t('Tutup Bantuan', 'Hide Guide') : t('Lihat Bantuan', 'Show Guide')}</span>
                  </button>
                </div>

                {/* Visible Chained Sequence Bar */}
                {currentStep.type === 'chained-camera' && chainedState && (
                  <div
                    data-testid="chained-sequence-bar"
                    className="p-2.5 sm:p-3 rounded-2xl border-2 border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#1E293B] flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
                  >
                    {chainedState.expectedSigns.map((signLabel, idx) => {
                      const isDone = Boolean(chainedState.completedSlots[idx]);
                      const isActive = !chainedState.completed && idx === chainedState.activeSlotIndex;
                      return (
                        <React.Fragment key={`${signLabel}-${idx}`}>
                          <div
                            data-testid={`chained-slot-${idx}`}
                            data-slot-status={isDone ? 'completed' : isActive ? 'active' : 'pending'}
                            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl font-black text-[11px] sm:text-xs uppercase tracking-wide border-2 flex items-center gap-1.5 transition-all ${
                              isDone
                                ? 'bg-[#E6FCF5] dark:bg-[#0B2B23] text-[#0CA678] dark:text-[#38D9A9] border-[#12B886] shadow-[0_2px_0_#0CA678]'
                                : isActive
                                ? 'bg-[#1A8CFF] text-white border-[#0066CC] shadow-[0_2px_0_#0066CC] ring-2 ring-[#1A8CFF]/30'
                                : 'bg-white dark:bg-[#162032] text-[#94A3B8] dark:text-[#64748B] border-[#E2E8F0] dark:border-[#334155]'
                            }`}
                          >
                            <span>
                              {idx + 1}. {signLabel.toUpperCase()}
                            </span>
                            {isDone && <Check size={14} weight="bold" aria-hidden="true" />}
                          </div>
                          {idx < chainedState.expectedSigns.length - 1 && (
                            <ArrowRight
                              size={14}
                              weight="bold"
                              className="text-[#94A3B8] dark:text-[#64748B] shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}

                {/* Slot-completed transient notification */}
                {slotFeedback && (
                  <div
                    data-testid="chained-slot-feedback"
                    className="px-3.5 py-2 rounded-xl bg-[#E6FCF5] dark:bg-[#0B2B23] border-2 border-[#12B886] text-[#0CA678] dark:text-[#38D9A9] text-xs font-black text-center animate-fadeIn"
                  >
                    {t(
                      `✓ "${slotFeedback}" berhasil! Sekarang peragakan isyarat berikutnya.`,
                      `✓ "${slotFeedback}" matched! Now perform the next sign.`
                    )}
                  </div>
                )}

                {/* Collapsible Gesture Guide */}
                {showCameraHint && (
                  <div className="p-3 sm:p-3.5 rounded-2xl border-2 border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#1E293B]">
                    <div className="flex items-center gap-3 min-w-0">
                      <ChibiSignDemonstrator
                        character={getCharacterForSign(activeTargetSign)}
                        signClass={activeTargetSign.roboflowClass}
                        size="sm"
                        className="shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-[#1E293B] dark:text-[#F8FAFC] leading-relaxed break-words">
                          {language === 'en' ? activeTargetSign.hintEn : activeTargetSign.hintId}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Mobile Tripod / Table Framing Reminder Strip */}
                {!detectionSuccess && (
                  <button
                    type="button"
                    onClick={() => setShowMobileCamModal(true)}
                    className="md:hidden w-full max-w-md mx-auto px-3 py-2 rounded-2xl bg-[#FFF8DB] dark:bg-[#FF9600]/15 border-2 border-[#FFC800] text-left flex items-center gap-2.5 cursor-pointer"
                  >
                    <DeviceMobileCamera
                      size={22}
                      weight="fill"
                      className="text-[#E68A00] dark:text-[#FFD43B] shrink-0"
                    />
                    <span className="text-[11px] font-extrabold text-[#7A5600] dark:text-[#FDE68A] leading-snug">
                      {t(
                        'Tips HP: Taruh HP di meja/tripod & mundur hingga area wajah + dada terlihat agar kedua tangan bebas.',
                        'Phone tip: Prop your phone on a table/tripod so your face & chest are visible and both hands are free.'
                      )}
                    </span>
                  </button>
                )}

                {/* Camera Viewport Frame */}
                <div
                  className={`relative w-full aspect-[4/3] max-w-md mx-auto bg-[#1E293B] rounded-2xl border-4 overflow-hidden flex items-center justify-center transition-colors ${
                    detectionSuccess
                      ? 'border-[#12B886] shadow-[0_6px_0_#0CA678]'
                      : 'border-[#1A8CFF] shadow-[0_6px_0_#0066CC]'
                  }`}
                >
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className={`absolute inset-0 w-full h-full object-cover transform -scale-x-100 transition-opacity duration-200 ${
                      streamActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                  />
                  <canvas ref={canvasRef} className="hidden" />

                  {/* Framing Guide Overlay */}
                  {streamActive && !detectionSuccess && (
                    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-end items-center p-2.5 sm:p-3 gap-2">
                      <div className="w-[72%] h-[64%] rounded-2xl border-2 border-dashed border-white/35" />
                      <div className="px-2.5 sm:px-3 py-1 rounded-full bg-black/60 backdrop-blur-sm border border-white/20 text-white text-[10px] sm:text-[11px] font-extrabold text-center shadow max-w-[92%]">
                        {t(
                          'Pastikan wajah & dada terlihat, lalu peragakan isyarat di depan dada',
                          'Keep face & chest visible, then sign clearly in front of your chest'
                        )}
                      </div>
                    </div>
                  )}

                  {/* Corner Viewfinder Brackets */}
                  <div className="absolute top-3 left-3 w-5 h-5 sm:w-6 sm:h-6 border-t-4 border-l-4 border-white pointer-events-none z-10" />
                  <div className="absolute top-3 right-3 w-5 h-5 sm:w-6 sm:h-6 border-t-4 border-r-4 border-white pointer-events-none z-10" />
                  <div className="absolute bottom-3 left-3 w-5 h-5 sm:w-6 sm:h-6 border-b-4 border-l-4 border-white pointer-events-none z-10" />
                  <div className="absolute bottom-3 right-3 w-5 h-5 sm:w-6 sm:h-6 border-b-4 border-r-4 border-white pointer-events-none z-10" />

                  {/* Permission Request / Activation Prompt Overlay */}
                  {!streamActive && !cameraError && !detectionSuccess && (
                    <div className="relative z-20 text-center p-3.5 sm:p-5 mt-6 text-white space-y-2 sm:space-y-3 max-w-[88%] sm:max-w-xs bg-black/50 backdrop-blur-sm rounded-2xl">
                      {cameraLoading && (
                        <div className="w-8 h-8 border-4 border-white/30 border-t-[#1A8CFF] rounded-full animate-spin mx-auto" />
                      )}
                      <p className="text-[11px] sm:text-xs font-extrabold leading-relaxed">
                        {cameraLoading
                          ? t(
                              'Meminta izin kamera... Pilih "Allow / Izinkan" pada popup browser, atau klik tombol di bawah.',
                              'Requesting camera permission... Click "Allow" in your browser prompt, or press below.'
                            )
                          : t(
                              'Klik tombol di bawah untuk mengizinkan dan menyalakan kamera.',
                              'Click below to allow and start your camera.'
                            )}
                      </p>
                      <DuoButton
                        variant="blue"
                        size="sm"
                        onClick={() => {
                          void startWebcam(true);
                        }}
                      >
                        <Camera size={16} weight="bold" className="mr-1.5 shrink-0" />
                        {t('Izinkan & Nyalakan Kamera', 'Allow & Start Camera')}
                      </DuoButton>
                    </div>
                  )}

                  {/* Permission/Error State */}
                  {cameraError && !detectionSuccess && (
                    <div className="relative z-20 text-center p-3.5 sm:p-5 mt-6 text-white space-y-2 sm:space-y-3 max-w-[88%] sm:max-w-xs bg-black/55 backdrop-blur-sm rounded-2xl">
                      <CameraSlash size={28} weight="bold" className="mx-auto text-[#FF4B4B]" />
                      <p className="text-[11px] sm:text-xs font-bold text-[#FFDFE0] leading-relaxed">
                        {cameraError}
                      </p>
                      <DuoButton
                        variant="blue"
                        size="sm"
                        onClick={() => {
                          void startWebcam(true);
                        }}
                      >
                        <Camera size={16} weight="bold" className="mr-1.5 shrink-0" />
                        {t('Izinkan & Coba Lagi', 'Allow & Retry Camera')}
                      </DuoButton>
                    </div>
                  )}

                  {/* Clean Learner Status Pill */}
                  <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 bg-black/75 backdrop-blur-sm text-white px-3.5 py-1 rounded-full text-xs font-black flex items-center gap-2 whitespace-nowrap max-w-[90%] truncate">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        detectionSuccess
                          ? 'bg-[#12B886]'
                          : handDetected && (confirmationProgress.count > 0 || targetConfidence >= 0.45)
                          ? 'bg-[#FFC800] animate-pulse'
                          : streamActive
                          ? 'bg-[#1A8CFF] animate-pulse'
                          : 'bg-gray-400'
                      }`}
                    />
                    <span className="truncate">
                      {detectionSuccess
                        ? t('Gerakan Sesuai! ✓', 'Sign Matched! ✓')
                        : handDetected && (confirmationProgress.count > 0 || targetConfidence >= 0.45)
                        ? t('Pertahankan posisi tangan...', 'Hold your hand position...')
                        : streamActive && !handDetected
                        ? t('Tunjukkan tangan di depan kamera', 'Show your hand in front of the camera')
                        : streamActive
                        ? t('Peragakan isyarat di depan kamera', 'Perform the sign in front of the camera')
                        : t('Menyiapkan kamera...', 'Preparing camera...')}
                    </span>
                  </div>
                </div>

                {/* Target Match Progress Bar */}
                {(() => {
                  const confirmRatio =
                    confirmationProgress.required > 0
                      ? confirmationProgress.count / confirmationProgress.required
                      : 0;
                  const confRatio = Math.min(1, targetConfidence / TARGET_CONFIDENCE_THRESHOLD);
                  const matchProgress = detectionSuccess
                    ? 100
                    : !handDetected
                    ? 0
                    : Math.min(95, Math.round((confirmRatio * 0.65 + confRatio * 0.35) * 95));
                  return (
                    <div className="max-w-md mx-auto space-y-1">
                      <div className="flex justify-between text-xs font-black text-[#64748B] dark:text-[#94A3B8]">
                        <span>{t('Kecocokan Gerakan', 'Gesture Match')}</span>
                        <span>
                          {detectionSuccess
                            ? t('Selesai', 'Complete')
                            : matchProgress >= 50
                            ? t('Hampir tepat', 'Almost there')
                            : t('Menunggu gerakan', 'Waiting for sign')}
                        </span>
                      </div>
                      <div className="h-3 w-full bg-[#E2E8F0] dark:bg-[#1E293B] rounded-full overflow-hidden p-0.5">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            detectionSuccess ? 'bg-[#12B886]' : 'bg-[#1A8CFF]'
                          }`}
                          style={{
                            width: `${matchProgress}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })()}

                {inferenceError && (
                  <div className="max-w-md mx-auto px-3.5 py-2 rounded-xl bg-[#FFF8DB] dark:bg-[#FFC800]/15 border border-[#FFC800] text-[#7A5600] dark:text-[#FFD43B] text-xs font-bold text-center">
                    {inferenceError}
                  </div>
                )}

                {/* Accessibility Skip Option */}
                <div className="max-w-md mx-auto pt-1 flex justify-center">
                  <DuoButton
                    variant="ghost"
                    size="sm"
                    onClick={handleNextStep}
                  >
                    {t('Tidak Bisa Pakai Kamera Sekarang', "Can't Use Camera Right Now")}
                  </DuoButton>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* 3. FIXED BOTTOM ACTION & FEEDBACK SHEET */}
      <footer
        className={`w-full shrink-0 min-h-[4.75rem] sm:min-h-[6.5rem] flex items-center px-4 sm:px-6 py-3 sm:py-4 transition-colors duration-200 select-none ${
          quizChecked && isAnswerCorrect
            ? 'bg-[#E6FCF5] dark:bg-[#0B2B23] border-t-2 border-[#12B886]'
            : quizChecked && !isAnswerCorrect
            ? 'bg-[#FFDFE0] dark:bg-[#2F1519] border-t-2 border-[#FF4B4B]'
            : 'bg-white dark:bg-[#0F172A] border-t-2 border-[#E2E8F0] dark:border-[#334155]'
        }`}
      >
        <div className="max-w-4xl w-full mx-auto flex items-center justify-between gap-3 sm:gap-4">
          {/* Study Step: Single Continue button */}
          {currentStep?.type === 'study' && (
            <>
              <div className="hidden sm:block" />
              <DuoButton
                variant="blue"
                size="lg"
                onClick={handleNextStep}
                className="w-full sm:w-auto sm:min-w-[160px]"
              >
                {t('LANJUTKAN', 'CONTINUE')}
              </DuoButton>
            </>
          )}

          {/* Quiz Step: Left LEWATI, Right PERIKSA / Feedback message */}
          {currentStep?.type === 'quiz' && (
            <>
              {quizChecked ? (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                  className="flex flex-col sm:flex-row sm:items-center justify-between w-full gap-3 sm:gap-4"
                >
                  {/* Feedback Message */}
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <motion.div
                      initial={{ scale: 0.65 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 520, damping: 20 }}
                      className={`w-11 h-11 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shrink-0 ${
                        isAnswerCorrect
                          ? 'bg-white dark:bg-[#0F172A] text-[#12B886] dark:text-[#38D9A9] shadow-[0_2px_0_#0CA678]'
                          : 'bg-white dark:bg-[#0F172A] text-[#FF4B4B] dark:text-[#FF8787] shadow-[0_2px_0_#EA2B2B]'
                      }`}
                    >
                      {isAnswerCorrect ? (
                        <Check size={26} weight="bold" />
                      ) : (
                        <X size={26} weight="bold" />
                      )}
                    </motion.div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4
                          className={`text-lg sm:text-2xl font-black leading-tight ${
                            isAnswerCorrect
                              ? 'text-[#0CA678] dark:text-[#38D9A9]'
                              : 'text-[#EA2B2B] dark:text-[#FF8787]'
                          }`}
                        >
                          {isAnswerCorrect
                            ? currentCombo >= 5
                              ? t('On fire!', 'On fire!')
                              : currentCombo >= 3
                              ? t('Mantap terus!', 'Unstoppable!')
                              : t('Luar biasa!', 'Amazing!')
                            : t('Jawaban yang benar:', 'Correct answer:')}
                        </h4>
                        {isAnswerCorrect && currentCombo >= 2 && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FF9600] text-white text-xs font-black shadow-[0_2px_0_#CC7800] whitespace-nowrap">
                            <Flame size={13} weight="fill" />
                            {currentCombo}x {t('KOMBO', 'COMBO')}
                          </span>
                        )}
                      </div>
                      {!isAnswerCorrect && currentStep.correctOptionIndex !== undefined && (
                        <p className="text-sm font-black text-[#EA2B2B] dark:text-[#FF8787] mt-0.5 break-words">
                          {currentStep.options?.[currentStep.correctOptionIndex]}
                        </p>
                      )}
                      {!isAnswerCorrect && brokenComboNotice && (
                        <p className="text-xs font-extrabold text-[#B91C1C] dark:text-[#FCA5A5] mt-0.5">
                          {t(
                            `Kombo ${brokenComboNotice}x terputus - ayo bangun lagi!`,
                            `${brokenComboNotice}x combo broken - build it right back!`
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Advance button */}
                  <DuoButton
                    variant={isAnswerCorrect ? 'mint' : 'red'}
                    size="lg"
                    onClick={handleNextStep}
                    className="w-full sm:w-auto sm:min-w-[160px] shrink-0"
                  >
                    {t('LANJUTKAN', 'CONTINUE')}
                  </DuoButton>
                </motion.div>
              ) : (
                <div className="flex items-center justify-between w-full gap-3">
                  <DuoButton
                    variant="white"
                    size="lg"
                    onClick={handleSkipGradedStep}
                    className="flex-1 sm:flex-initial"
                  >
                    {t('LEWATI', 'SKIP')}
                  </DuoButton>

                  <DuoButton
                    variant="blue"
                    size="lg"
                    disabled={!selectedOption}
                    onClick={handleCheckQuiz}
                    className="flex-1 sm:flex-initial sm:min-w-[160px]"
                  >
                    {t('PERIKSA', 'CHECK')}
                  </DuoButton>
                </div>
              )}
            </>
          )}

          {/* Word-Bank Sentence Quiz Step */}
          {currentStep?.type === 'word-bank' && (
            <>
              {quizChecked ? (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                  className="flex flex-col sm:flex-row sm:items-center justify-between w-full gap-3 sm:gap-4"
                >
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <motion.div
                      initial={{ scale: 0.65 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 520, damping: 20 }}
                      className={`w-11 h-11 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shrink-0 ${
                        isAnswerCorrect
                          ? 'bg-white dark:bg-[#0F172A] text-[#12B886] dark:text-[#38D9A9] shadow-[0_2px_0_#0CA678]'
                          : 'bg-white dark:bg-[#0F172A] text-[#FF4B4B] dark:text-[#FF8787] shadow-[0_2px_0_#EA2B2B]'
                      }`}
                    >
                      {isAnswerCorrect ? (
                        <Check size={26} weight="bold" />
                      ) : (
                        <X size={26} weight="bold" />
                      )}
                    </motion.div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4
                          className={`text-lg sm:text-2xl font-black leading-tight ${
                            isAnswerCorrect
                              ? 'text-[#0CA678] dark:text-[#38D9A9]'
                              : 'text-[#EA2B2B] dark:text-[#FF8787]'
                          }`}
                        >
                          {isAnswerCorrect
                            ? t('Urutan tepat!', 'Correct sequence!')
                            : t('Urutan belum tepat. Jawaban benar:', 'Incorrect order. Correct answer:')}
                        </h4>
                        {isAnswerCorrect && currentCombo >= 2 && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FF9600] text-white text-xs font-black shadow-[0_2px_0_#CC7800] whitespace-nowrap">
                            <Flame size={13} weight="fill" />
                            {currentCombo}x {t('KOMBO', 'COMBO')}
                          </span>
                        )}
                      </div>
                      {!isAnswerCorrect && currentStep.sentence && (
                        <p
                          data-testid="word-bank-expected-answer"
                          className="text-sm font-black text-[#EA2B2B] dark:text-[#FF8787] mt-0.5 break-words"
                        >
                          {currentStep.sentence.signs.join(' + ')}
                        </p>
                      )}
                      {!isAnswerCorrect && brokenComboNotice && (
                        <p className="text-xs font-extrabold text-[#B91C1C] dark:text-[#FCA5A5] mt-0.5">
                          {t(
                            `Kombo ${brokenComboNotice}x terputus - ayo bangun lagi!`,
                            `${brokenComboNotice}x combo broken - build it right back!`
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end shrink-0">
                    {!isAnswerCorrect && (
                      <DuoButton
                        variant="white"
                        size="lg"
                        onClick={handleRetryWordBank}
                        className="flex-1 sm:flex-initial px-3 sm:px-6 text-xs sm:text-base whitespace-nowrap"
                      >
                        <ArrowCounterClockwise size={16} weight="bold" className="mr-1.5 shrink-0" />
                        {t('COBA LAGI', 'TRY AGAIN')}
                      </DuoButton>
                    )}
                    <DuoButton
                      variant={isAnswerCorrect ? 'mint' : 'red'}
                      size="lg"
                      onClick={handleNextStep}
                      className="flex-1 sm:flex-initial sm:min-w-[150px] px-3 sm:px-6 text-xs sm:text-base whitespace-nowrap"
                    >
                      {t('LANJUTKAN', 'CONTINUE')}
                    </DuoButton>
                  </div>
                </motion.div>
              ) : (
                <div className="flex items-center justify-between w-full gap-3">
                  <DuoButton
                    variant="white"
                    size="lg"
                    onClick={handleSkipGradedStep}
                    className="flex-1 sm:flex-initial"
                  >
                    {t('LEWATI', 'SKIP')}
                  </DuoButton>

                  <DuoButton
                    variant="blue"
                    size="lg"
                    disabled={selectedWordIndices.length === 0}
                    onClick={handleCheckWordBank}
                    className="flex-1 sm:flex-initial sm:min-w-[160px]"
                  >
                    {t('PERIKSA', 'CHECK')}
                  </DuoButton>
                </div>
              )}
            </>
          )}

          {/* Camera & Chained-Camera Step */}
          {(currentStep?.type === 'camera' || currentStep?.type === 'chained-camera') && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between w-full gap-2.5 sm:gap-4">
              {detectionSuccess ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                  className="flex items-center gap-2.5 sm:gap-3 flex-wrap"
                >
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#12B886] text-white flex items-center justify-center font-black shrink-0">
                    <Check size={20} weight="bold" />
                  </div>
                  <span className="font-black text-base sm:text-lg text-[#0CA678] dark:text-[#38D9A9]">
                    {currentStep.type === 'chained-camera'
                      ? t('Kalimat Selesai!', 'Sentence Completed!')
                      : t('Gerakan Sesuai!', 'Gesture Matched!')}
                  </span>
                  {currentCombo >= 2 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FF9600] text-white text-xs font-black shadow-[0_2px_0_#CC7800]">
                      <Flame size={13} weight="fill" />
                      {currentCombo}x
                    </span>
                  )}
                </motion.div>
              ) : (
                <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] leading-snug">
                  {currentStep.type === 'chained-camera' && chainedState
                    ? t(
                        `Isyarat ${activeChainedIndex + 1} dari ${chainedState.expectedSigns.length}: Peragakan "${activeTargetClass}" di depan kamera.`,
                        `Sign ${activeChainedIndex + 1} of ${chainedState.expectedSigns.length}: Perform "${activeTargetClass}" in front of the camera.`
                      )
                    : t(
                        'Peragakan gerakan isyarat di depan kamera sampai indikator menyala.',
                        'Perform the sign in front of the camera until the indicator confirms a match.'
                      )}
                </p>
              )}

              <DuoButton
                variant={detectionSuccess ? 'mint' : 'blue'}
                size="lg"
                disabled={!detectionSuccess}
                onClick={handleNextStep}
                className="w-full sm:w-auto sm:min-w-[160px] shrink-0"
              >
                {t('LANJUTKAN', 'CONTINUE')}
              </DuoButton>
            </div>
          )}
        </div>
      </footer>

      {/* Mobile Phone Camera Setup Reminder Modal */}
      <Modal
        isOpen={showMobileCamModal}
        onClose={() => acknowledgeMobileCamTip(true)}
        title={t('Persiapan Kamera di HP', 'Mobile Camera Setup')}
      >
        <div className="space-y-4 select-none">
          <div className="flex items-center justify-center">
            <div className="w-16 h-16 rounded-2xl bg-[#FFF8DB] dark:bg-[#FFC800]/15 border-2 border-[#FFC800] shadow-[0_3px_0_#E5B400] flex items-center justify-center text-[#E68A00] dark:text-[#FFD43B]">
              <DeviceMobileCamera size={36} weight="fill" />
            </div>
          </div>

          <p className="text-xs font-extrabold text-[#64748B] dark:text-[#94A3B8] text-center leading-relaxed">
            {t(
              'Banyak isyarat BISINDO membutuhkan kedua tangan dan ruang gerak di depan tubuh. Agar kamera mendeteksi dengan akurat:',
              'Many BISINDO signs use both hands in front of your upper body. For accurate camera detection:'
            )}
          </p>

          <div className="space-y-2.5">
            <div className="p-3.5 rounded-2xl bg-[#F8FAFC] dark:bg-[#162032] border-2 border-[#E2E8F0] dark:border-[#334155] flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#1A8CFF] text-white font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <p className="text-xs font-bold text-[#1E293B] dark:text-[#F8FAFC] leading-relaxed">
                {t(
                  'Taruh atau sandarkan HP di atas meja / tripod — jangan dipegang satu tangan agar kedua tanganmu bebas bergerak.',
                  'Place or prop your phone on a table or tripod — avoid holding it so both hands can sign freely.'
                )}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#F8FAFC] dark:bg-[#162032] border-2 border-[#E2E8F0] dark:border-[#334155] flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#FF9600] text-white font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <p className="text-xs font-bold text-[#1E293B] dark:text-[#F8FAFC] leading-relaxed">
                {t(
                  'Atur jarak sedikit mundur sampai area wajah dan dada terlihat jelas di layar dengan cahaya menghadap ke arahmu.',
                  'Step back slightly until your face and chest area are clearly visible with good front lighting.'
                )}
              </p>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <DuoButton
              variant="blue"
              size="md"
              fullWidth
              onClick={() => acknowledgeMobileCamTip(true)}
            >
              <Camera size={18} weight="bold" className="mr-1.5" />
              {t('SIAP, NYALAKAN KAMERA', 'READY, START CAMERA')}
            </DuoButton>

            <DuoButton
              variant="ghost"
              size="sm"
              fullWidth
              onClick={() => {
                acknowledgeMobileCamTip(false);
                handleNextStep();
              }}
            >
              {t('Tidak Bisa Pakai Kamera Sekarang', "Can't Use Camera Right Now")}
            </DuoButton>
          </div>
        </div>
      </Modal>

      {/* Completion Modal (Learn Level or Character Practice) */}
      <Modal
        isOpen={isCompletedModalOpen}
        onClose={() => navigate(exitRoute)}
        maxWidth="max-w-lg"
      >
        {(() => {
          const levelInfoBar = getXpLevelInfo(barXp);
          const finalLevelInfo = getXpLevelInfo(earnedSummary?.newXp ?? barXp);
          return (
            <div className="text-center space-y-4 sm:space-y-5 p-0.5 sm:p-1 select-none">
              {/* Cheering Mascot Header */}
              <div className="relative flex flex-col items-center">
                {earnedSummary?.leveledUp && (
                  <motion.div
                    initial={{ scale: 0.7, opacity: 0, y: 8 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    transition={{ delay: 0.35, type: 'spring', stiffness: 460, damping: 20 }}
                    className="mb-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFC800] text-[#1E293B] font-black text-xs uppercase tracking-wider shadow-[0_3px_0_#E5B400]"
                  >
                    <Crown size={15} weight="fill" />
                    <span>
                      {t(`NAIK LEVEL! Lv. ${earnedSummary.newLevel}`, `LEVEL UP! Lv. ${earnedSummary.newLevel}`)}
                    </span>
                  </motion.div>
                )}

                <div className="flex items-center justify-center">
                  <Mascot
                    directions={
                      completionMascot === 'rafael'
                        ? '/mascots/rafael-directions.webp'
                        : '/mascots/kana-directions.webp'
                    }
                    reactions={
                      completionMascot === 'rafael'
                        ? '/mascots/rafael-reactions.webp'
                        : '/mascots/kana-reactions.webp'
                    }
                    size={104}
                    label={completionMascot === 'rafael' ? 'Rafael' : 'Kana'}
                    forcedReaction={earnedSummary?.leveledUp ? 'heart' : 'delighted'}
                    bounceKey={isCompletedModalOpen ? 1 : 0}
                  />
                </div>
              </div>

              <div>
                <h3 className="font-black text-2xl sm:text-3xl text-[#1E293B] dark:text-[#F8FAFC] leading-tight">
                  {isCharacterPractice
                    ? t('Latihan Karakter Selesai!', 'Character Practice Complete!')
                    : t('Level Selesai!', 'Lesson Complete!')}
                </h3>
                <p className="text-xs sm:text-sm font-extrabold text-[#64748B] dark:text-[#94A3B8] mt-1">
                  {earnedSummary?.isPerfect
                    ? t(
                        'Sempurna! Tanpa satu pun kesalahan di sesi ini!',
                        'Flawless! Zero mistakes in this session!'
                      )
                    : isCharacterPractice
                    ? t(
                        `Kamu menyelesaikan latihan ${characterCategory === 'abjad' ? 'Abjad' : 'Angka'}: ${practicedCharacterClasses.join(', ')}.`,
                        `You practiced ${characterCategory === 'abjad' ? 'Alphabet' : 'Number'} signs: ${practicedCharacterClasses.join(', ')}.`
                      )
                    : t(
                        `Kamu menyelesaikan semua latihan di Level ${levelId}.`,
                        `You practiced all signs in Level ${levelId}.`
                      )}
                </p>
              </div>

              {/* Reward Stat Cards (XP + Streak + optional Character Mastery) */}
              <div className={`grid gap-2 sm:gap-3 ${isCharacterPractice ? 'grid-cols-3' : 'grid-cols-2'}`}>
                {/* Animated XP Card */}
                <div className="p-2.5 sm:p-3.5 bg-white dark:bg-[#162032] rounded-2xl border-2 border-[#1A8CFF] shadow-[0_4px_0_#0066CC] text-center min-w-0">
                  <span className="text-[10px] sm:text-[11px] font-black uppercase text-[#0066CC] dark:text-[#60B2FF] tracking-wider block truncate">
                    TOTAL XP
                  </span>
                  <div className="font-black text-xl sm:text-3xl text-[#1A8CFF] dark:text-[#60B2FF] mt-1 flex items-center justify-center gap-0.5 sm:gap-1 tabular-nums">
                    <Lightning size={18} weight="fill" className="shrink-0" />
                    <span>+{displayedXp}</span>
                  </div>
                </div>

                {/* Daily Streak Card */}
                <div className="p-2.5 sm:p-3.5 bg-white dark:bg-[#162032] rounded-2xl border-2 border-[#FF9600] shadow-[0_4px_0_#CC7800] text-center min-w-0">
                  <span className="text-[10px] sm:text-[11px] font-black uppercase text-[#FF9600] tracking-wider block truncate">
                    STREAK
                  </span>
                  <div className="font-black text-xl sm:text-3xl text-[#FF9600] mt-1 flex items-center justify-center gap-0.5 sm:gap-1">
                    <Flame size={18} weight="fill" className="shrink-0" />
                    <span>{earnedSummary?.streak ?? 1}</span>
                  </div>
                  <span className="text-[9px] sm:text-[10px] font-black uppercase text-[#CC7800] dark:text-[#FFB74D] block mt-0.5 leading-tight">
                    {earnedSummary?.streakIncremented
                      ? t('+1 HARI!', '+1 DAY!')
                      : t('AKTIF HARI INI', 'ACTIVE TODAY')}
                  </span>
                </div>

                {isCharacterPractice && (
                  <div className="p-2.5 sm:p-3.5 bg-white dark:bg-[#162032] rounded-2xl border-2 border-[#FFC800] shadow-[0_4px_0_#E5B400] text-center min-w-0">
                    <span className="text-[10px] sm:text-[11px] font-black uppercase text-[#B58100] dark:text-[#FFD43B] tracking-wider block truncate">
                      {t('KUASA', 'MASTERY')}
                    </span>
                    <div className="font-black text-xl sm:text-3xl text-[#E5B400] dark:text-[#FFD43B] mt-1">
                      {characterMasterySummary?.averageMastery ?? 0}%
                    </div>
                    <span className="text-[9px] sm:text-[10px] font-black text-[#B58100] dark:text-[#FFD43B] block mt-0.5 leading-tight">
                      {characterMasterySummary && characterMasterySummary.averageDelta > 0
                        ? `+${characterMasterySummary.averageDelta}%`
                        : t('Maksimal', 'Maxed')}
                    </span>
                  </div>
                )}
              </div>

              {/* XP Breakdown Pills */}
              {earnedSummary && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-black">
                  <span className="px-2.5 py-1 rounded-xl bg-[#E6F3FF] dark:bg-[#1A8CFF]/15 text-[#0066CC] dark:text-[#60B2FF]">
                    {t('Dasar', 'Base')} +{earnedSummary.baseXp}
                  </span>
                  {earnedSummary.comboBonus > 0 && (
                    <span className="px-2.5 py-1 rounded-xl bg-[#FFF3E0] dark:bg-[#FF9600]/20 text-[#E65100] dark:text-[#FFB74D]">
                      🔥 {t('Kombo', 'Combo')} +{earnedSummary.comboBonus}
                    </span>
                  )}
                  {earnedSummary.perfectBonus > 0 && (
                    <span className="px-2.5 py-1 rounded-xl bg-[#E6FCF5] dark:bg-[#0B2B23] text-[#0CA678] dark:text-[#38D9A9]">
                      ✦ {t('Tanpa Salah', 'Flawless')} +{earnedSummary.perfectBonus}
                    </span>
                  )}
                  {earnedSummary.streakBonus > 0 && (
                    <span className="px-2.5 py-1 rounded-xl bg-[#FFF8DB] dark:bg-[#FFC800]/20 text-[#9A5B00] dark:text-[#FFD43B]">
                      ⚡ {t('Bonus Streak', 'Streak Bonus')} +{earnedSummary.streakBonus}
                    </span>
                  )}
                </div>
              )}

              {/* Animated XP Rank & Level Progress Bar */}
              {earnedSummary && (
                <div className="p-3 sm:p-3.5 rounded-2xl bg-[#F8FAFC] dark:bg-[#162032] border-2 border-[#E2E8F0] dark:border-[#334155] space-y-2 text-left">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-black">
                    <span className="text-[#1E293B] dark:text-[#F8FAFC] flex items-center gap-1.5">
                      <Crown size={15} weight="fill" className="text-[#FFC800] shrink-0" />
                      Lv. {finalLevelInfo.level} ·{' '}
                      {language === 'en' ? finalLevelInfo.titleEn : finalLevelInfo.titleId}
                    </span>
                    <span className="text-[#1A8CFF] dark:text-[#60B2FF]">
                      {finalLevelInfo.xpToNext} XP {t(`ke Lv. ${finalLevelInfo.level + 1}`, `to Lv. ${finalLevelInfo.level + 1}`)}
                    </span>
                  </div>
                  <div className="h-3 w-full bg-[#E2E8F0] dark:bg-[#0F172A] rounded-full overflow-hidden p-0.5">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#1A8CFF] to-[#38D9A9] transition-all duration-700 ease-out"
                      style={{ width: `${Math.max(4, levelInfoBar.progressPercent)}%` }}
                    />
                  </div>
                  {earnedSummary.bestCombo >= 3 && (
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-extrabold text-[#64748B] dark:text-[#94A3B8]">
                      <span>
                        {t('Rekor Kombo Terbaik:', 'All-time Best Combo:')}{' '}
                        <strong className="text-[#FF9600]">{earnedSummary.bestCombo}x</strong>
                      </span>
                      {earnedSummary.isNewBestCombo && (
                        <span className="text-[#FF9600] font-black uppercase">
                          {t('REKOR BARU!', 'NEW RECORD!')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="pt-1">
                <DuoButton
                  variant="blue"
                  size="lg"
                  fullWidth
                  onClick={() => navigate(exitRoute)}
                >
                  {t('SELESAI', 'DONE')}
                </DuoButton>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Mobile Camera Placement Tip Modal */}
      <Modal
        isOpen={showMobileCamModal}
        onClose={() => acknowledgeMobileCamTip(false)}
        maxWidth="max-w-sm"
      >
        <div className="text-center space-y-4 select-none">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E6F3FF] dark:bg-[#1A8CFF]/15 border-2 border-[#1A8CFF] flex items-center justify-center text-[#1A8CFF] dark:text-[#60B2FF]">
            <DeviceMobileCamera size={30} weight="fill" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-black text-xl text-[#1E293B] dark:text-[#F8FAFC]">
              {t('Tips Kamera di HP', 'Mobile Camera Tip')}
            </h3>
            <p className="text-xs sm:text-sm font-bold text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              {t(
                'Sandarkan HP pada posisi stabil sejajar dada atau wajah agar kedua tanganmu bebas memperagakan isyarat BISINDO dengan jelas.',
                'Prop your phone up stably at chest or face height so both hands are free to sign clearly.'
              )}
            </p>
          </div>
          <div className="flex flex-col gap-2 pt-1">
            <DuoButton
              variant="blue"
              size="md"
              fullWidth
              onClick={() => acknowledgeMobileCamTip(true)}
            >
              {t('MENGERTI & NYALAKAN KAMERA', 'GOT IT & START CAMERA')}
            </DuoButton>
            <DuoButton
              variant="ghost"
              size="sm"
              fullWidth
              onClick={() => acknowledgeMobileCamTip(false)}
            >
              {t('Nanti Saja', 'Not Now')}
            </DuoButton>
          </div>
        </div>
      </Modal>
    </div>
  );
};
