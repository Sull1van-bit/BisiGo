import React, { useState, useRef, useEffect } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { Sidebar } from '../components/Sidebar';
import { UserStatusCard } from '../components/UserStatusCard';
import { DuoButton } from '../components/DuoButton';
import { Mascot } from '../components/Mascot';
import { CURRICULUM } from '../curriculum';
import { LevelData, UnitData } from '../types';
import {
  Lock,
  Star,
  VideoCamera,
  BookOpen,
  Crown,
  Play,
  TextAa,
  Flame,
  Lightning,
} from '@phosphor-icons/react';
import { motion, AnimatePresence } from 'framer-motion';
import type { DuoButtonVariant } from '../components/DuoButton';
import { playSfx } from '../utils/audio';
import { getStreakStatus, getXpLevelInfo } from '../utils/progression';

interface UnitThemeStyle {
  bannerBg: string;
  bannerShadow: string;
  guidebookIconColor: string;
  nodeUnlockedBg: string;
  ringBorder: string;
  badgeClasses: string;
  ctaVariant: DuoButtonVariant;
}

const UNIT_THEMES: Record<UnitData['theme'], UnitThemeStyle> = {
  emerald: {
    bannerBg: 'bg-[#12B886]',
    bannerShadow: 'shadow-[0_4px_0_#0CA678]',
    guidebookIconColor: 'text-[#0CA678]',
    nodeUnlockedBg: 'bg-[#12B886] text-white shadow-[0_6px_0_#0CA678] hover:bg-[#20C997]',
    ringBorder: 'border-[#12B886]',
    badgeClasses: 'bg-[#E6FCF5] dark:bg-[#0B2B23] text-[#0CA678] dark:text-[#38D9A9]',
    ctaVariant: 'mint',
  },
  blue: {
    bannerBg: 'bg-[#1A8CFF]',
    bannerShadow: 'shadow-[0_4px_0_#0066CC]',
    guidebookIconColor: 'text-[#0066CC]',
    nodeUnlockedBg: 'bg-[#1A8CFF] text-white shadow-[0_6px_0_#0066CC] hover:bg-[#339BFF]',
    ringBorder: 'border-[#1A8CFF]',
    badgeClasses: 'bg-[#E6F3FF] dark:bg-[#1A8CFF]/15 text-[#0066CC] dark:text-[#60B2FF]',
    ctaVariant: 'blue',
  },
  gold: {
    bannerBg: 'bg-[#E68A00]',
    bannerShadow: 'shadow-[0_4px_0_#B36B00]',
    guidebookIconColor: 'text-[#B36B00]',
    nodeUnlockedBg: 'bg-[#FF9600] text-white shadow-[0_6px_0_#CC7800] hover:bg-[#FFA726]',
    ringBorder: 'border-[#FF9600]',
    badgeClasses: 'bg-[#FFF8DB] dark:bg-[#FF9600]/15 text-[#9A5B00] dark:text-[#FFD43B]',
    ctaVariant: 'gold',
  },
  violet: {
    bannerBg: 'bg-[#7C3AED]',
    bannerShadow: 'shadow-[0_4px_0_#5B21B6]',
    guidebookIconColor: 'text-[#5B21B6]',
    nodeUnlockedBg: 'bg-[#7C3AED] text-white shadow-[0_6px_0_#5B21B6] hover:bg-[#8B5CF6]',
    ringBorder: 'border-[#7C3AED]',
    badgeClasses: 'bg-[#F3E8FF] dark:bg-[#7C3AED]/20 text-[#6D28D9] dark:text-[#C4B5FD]',
    ctaVariant: 'cobalt',
  },
  teal: {
    bannerBg: 'bg-[#0D9488]',
    bannerShadow: 'shadow-[0_4px_0_#0F766E]',
    guidebookIconColor: 'text-[#0F766E]',
    nodeUnlockedBg: 'bg-[#0D9488] text-white shadow-[0_6px_0_#0F766E] hover:bg-[#14B8A6]',
    ringBorder: 'border-[#0D9488]',
    badgeClasses: 'bg-[#CCFBF1] dark:bg-[#0D9488]/20 text-[#0F766E] dark:text-[#5EEAD4]',
    ctaVariant: 'mint',
  },
};

function buildConnectorPath(
  nodeCount: number,
  offsets: number[],
  topY: number,
  rowStep: number
): { path: string; height: number } {
  if (nodeCount <= 1) {
    return { path: '', height: Math.max(120, topY + 64) };
  }

  const points = Array.from({ length: nodeCount }, (_, idx) => ({
    x: 100 + offsets[idx % offsets.length],
    y: topY + idx * rowStep,
  }));

  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const midY = (prev.y + curr.y) / 2;
    d += ` C ${prev.x} ${midY}, ${curr.x} ${midY}, ${curr.x} ${curr.y}`;
  }

  return {
    path: d,
    height: points[points.length - 1].y + 64,
  };
}

export const LearnPage: React.FC = () => {
  const {
    user,
    unlockedLevels,
    completedLevels,
    streak,
    lastCompletedDate,
    xp,
    currentCombo,
    bestCombo,
    language,
    t,
  } = useApp();
  const navigate = useNavigate();
  const streakInfo = getStreakStatus(streak, lastCompletedDate);
  const levelInfo = getXpLevelInfo(xp);

  // Active popover state
  const [selectedNode, setSelectedNode] = useState<{
    level: LevelData;
    unit: UnitData;
    rect?: DOMRect;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  // Close popover on outside click or Escape key
  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.node-popover-container') && !target.closest('.path-node-btn')) {
        setSelectedNode(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedNode(null);
      }
    };
    document.addEventListener('click', handleDocumentClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('click', handleDocumentClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Keep opened popover fully visible above bottom viewport / mobile nav
  useEffect(() => {
    if (!selectedNode) return;
    const frameId = requestAnimationFrame(() => {
      popoverRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    return () => cancelAnimationFrame(frameId);
  }, [selectedNode]);

  if (user === null) {
    return <Navigate to="/" replace />;
  }

  // Find the current active level (first unlocked not yet completed)
  const currentActiveLevelId = (() => {
    for (const unit of CURRICULUM) {
      for (const level of unit.levels) {
        if (unlockedLevels.includes(level.id) && !completedLevels.includes(level.id)) {
          return level.id;
        }
      }
    }
    return null;
  })();

  const handleNodeClick = (level: LevelData, unit: UnitData) => {
    playSfx('select');
    if (selectedNode?.level.id === level.id) {
      setSelectedNode(null);
    } else {
      setSelectedNode({ level, unit });
    }
  };

  // S-Curve horizontal offset for path nodes: 0px, 48px, 0px, -48px
  const sOffsets = [0, 48, 0, -48];

  return (
    <div className="min-h-screen bg-white dark:bg-[#0F172A] flex pb-24 md:pb-0 overflow-x-clip transition-colors duration-200" ref={containerRef}>
      {/* 1. Left Sidebar */}
      <Sidebar />

      {/* 2. Main Content & 3. Right Sidebar Shell */}
      <div className="flex-1 min-w-0 flex justify-center px-3.5 sm:px-4 lg:px-8 py-4 sm:py-6">
        <div className="flex justify-center gap-8 xl:gap-12 w-full min-w-0 max-w-5xl">
          {/* Center Column: The Real Duolingo Stepping-Stone Path */}
          <main className="w-full min-w-0 max-w-[540px] pt-1 sm:pt-2 pb-28 space-y-6 sm:space-y-10">
            {/* Compact Mobile/Tablet Progression Strip (visible when right sidebar is hidden) */}
            <div className="lg:hidden grid grid-cols-3 gap-2">
              <div className="min-w-0 bg-[#F8FAFC] dark:bg-[#1E293B] border-2 border-[#E2E8F0] dark:border-[#334155] rounded-2xl px-2 sm:px-3 py-2 flex items-center justify-center gap-1 sm:gap-1.5 font-black text-xs sm:text-sm text-[#FF9600] whitespace-nowrap">
                <Flame size={16} weight="fill" className="shrink-0" />
                <span className="truncate">
                  {streakInfo.effectiveStreak} {t('Hr', 'd')}
                </span>
              </div>
              <div className="min-w-0 bg-[#F8FAFC] dark:bg-[#1E293B] border-2 border-[#E2E8F0] dark:border-[#334155] rounded-2xl px-2 sm:px-3 py-2 flex items-center justify-center gap-1 sm:gap-1.5 font-black text-xs sm:text-sm text-[#1A8CFF] dark:text-[#60B2FF] whitespace-nowrap">
                <Lightning size={16} weight="fill" className="shrink-0" />
                <span className="truncate">
                  Lv.{levelInfo.level} · {xp}
                </span>
              </div>
              <div className="min-w-0 bg-[#F8FAFC] dark:bg-[#1E293B] border-2 border-[#E2E8F0] dark:border-[#334155] rounded-2xl px-2 sm:px-3 py-2 flex items-center justify-center gap-1 sm:gap-1.5 font-black text-xs sm:text-sm text-[#E5B400] dark:text-[#FFD43B] whitespace-nowrap">
                <Crown size={16} weight="fill" className="shrink-0" />
                <span className="truncate">{currentCombo > 0 ? `${currentCombo}x` : `${bestCombo}x`}</span>
              </div>
            </div>

            {/* Quick-link banner to Characters (Abjad A-Z & Angka 0-10) */}
            <div className="bg-[#F8FAFC] dark:bg-[#1E293B] rounded-2xl border-2 border-[#E2E8F0] dark:border-[#334155] p-3.5 sm:p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-xl bg-[#E6F3FF] dark:bg-[#1A8CFF]/15 border-2 border-[#1A8CFF] flex items-center justify-center text-[#1A8CFF] dark:text-[#60B2FF] shrink-0">
                  <TextAa size={20} weight="bold" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-black text-sm text-[#1E293B] dark:text-[#F8FAFC] truncate">
                    {t('Huruf (A-Z) & Angka (0-10)', 'Alphabet (A-Z) & Numbers (0-10)')}
                  </p>
                  <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                    {t(
                      'Latih ejaan jari dan angka di halaman khusus Karakter.',
                      'Practice fingerspelling and numbers in the dedicated Characters track.'
                    )}
                  </p>
                </div>
              </div>

              <DuoButton
                variant="white-blue"
                size="sm"
                to="/characters"
                className="shrink-0"
              >
                <span>{t('BUKA', 'OPEN')}</span>
              </DuoButton>
            </div>

            {CURRICULUM.map((unit: UnitData, unitIndex: number) => {
              const themeStyle = UNIT_THEMES[unit.theme] ?? UNIT_THEMES.blue;
              const useRafael = unitIndex % 2 === 0;
              const tutorName = useRafael ? 'Rafael' : 'Kana';
              const isFirstLevelCurrent = unit.levels[0]?.id === currentActiveLevelId;
              const connector = buildConnectorPath(
                unit.levels.length,
                sOffsets,
                isFirstLevelCurrent ? 78 : 50,
                146
              );

              return (
                <section key={unit.id} className="space-y-8">
                  {/* Unit Header Banner with Guidebook button */}
                  <div
                    data-testid={`unit-banner-${unit.id}`}
                    className={`${themeStyle.bannerBg} rounded-2xl p-4 sm:p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 ${themeStyle.bannerShadow}`}
                  >
                    <div className="space-y-1 min-w-0">
                      <span className="text-xs font-black uppercase tracking-wider opacity-90 block">
                        UNIT {unitIndex + 1}
                      </span>
                      <h2 className="font-black text-lg sm:text-2xl tracking-tight leading-tight">
                        {language === 'en' ? unit.title.en : unit.title.id}
                      </h2>
                      <p className="text-xs sm:text-sm font-bold opacity-95 max-w-sm">
                        {language === 'en' ? unit.description.en : unit.description.id}
                      </p>
                    </div>

                    <DuoButton
                      variant="white"
                      size="sm"
                      to="/dictionary"
                      className="shrink-0 self-start sm:self-auto font-black text-xs"
                    >
                      <BookOpen size={18} weight="bold" className={`mr-1.5 ${themeStyle.guidebookIconColor} dark:text-[#F8FAFC]`} />
                      {t('KAMUS', 'GUIDEBOOK')}
                    </DuoButton>
                  </div>

                  {/* 3D Stepping-Stone Path Nodes */}
                  <div className="relative flex flex-col items-center">
                    <div
                      className={`hidden sm:block absolute z-10 ${
                        useRafael ? 'top-28 left-1 sm:left-3' : 'top-72 right-1 sm:right-3'
                      }`}
                    >
                      <Mascot
                        directions={useRafael ? '/mascots/rafael-directions.webp' : '/mascots/kana-directions.webp'}
                        reactions={useRafael ? '/mascots/rafael-reactions.webp' : '/mascots/kana-reactions.webp'}
                        size={104}
                        label={tutorName}
                      />
                    </div>

                    <div
                      className={`relative w-full pb-4 flex flex-col items-center gap-12 ${
                        isFirstLevelCurrent ? 'pt-11' : 'pt-4'
                      }`}
                    >
                      {/* Dynamic SVG Connector Path scaled to unit.levels.length */}
                      {connector.path && (
                        <svg
                          className="absolute z-0 top-0 bottom-0 left-1/2 -translate-x-1/2 w-[200px] h-full pointer-events-none"
                          viewBox={`0 0 200 ${connector.height}`}
                          preserveAspectRatio="none"
                          aria-hidden="true"
                        >
                          <path
                            d={connector.path}
                            fill="none"
                            className="stroke-[#E2E8F0] dark:stroke-[#334155]"
                            strokeWidth="8"
                            strokeLinecap="round"
                            strokeDasharray="12 12"
                          />
                        </svg>
                      )}

                      {unit.levels.map((level, idx) => {
                        const isCompleted = completedLevels.includes(level.id);
                        const isUnlocked = unlockedLevels.includes(level.id);
                        const isCurrent = level.id === currentActiveLevelId;
                        const isSelected = selectedNode?.level.id === level.id;
                        const offsetPx = sOffsets[idx % sOffsets.length];
                        const sentenceCount = level.sentences?.length ?? 0;

                        // 3D Node Color Tokens
                        let nodeBg =
                          'bg-[#E2E8F0] dark:bg-[#283548] text-[#94A3B8] dark:text-[#64748B] shadow-[0_6px_0_#CBD5E1] dark:shadow-[0_6px_0_#070B14]';
                        if (isCompleted) {
                          nodeBg =
                            'bg-[#FFC800] text-white shadow-[0_6px_0_#E5B400] hover:bg-[#FFD324]';
                        } else if (isUnlocked) {
                          nodeBg = themeStyle.nodeUnlockedBg;
                        }

                        const levelSummaryText = level.isUnitReview
                          ? t('Ujian Kalimat & Kamera', 'Sentence & Camera Review')
                          : sentenceCount > 0 && level.signs.length === 0
                          ? `${sentenceCount} ${t('Latihan Kalimat BISINDO', 'BISINDO Sentence Exercises')}`
                          : sentenceCount > 0
                          ? `${level.signs.length} ${t('Isyarat', 'Signs')} · ${sentenceCount} ${t('Kalimat', 'Sentences')}`
                          : `${level.signs.length} ${t('Isyarat BISINDO', 'BISINDO Signs')}`;

                        return (
                          <div
                            key={level.id}
                            className={`relative flex flex-col items-center ${
                              isCurrent && idx > 0 ? 'mt-5' : ''
                            }`}
                          >
                            <div
                              className="relative z-10 flex flex-col items-center"
                              style={{ transform: `translateX(${offsetPx}px)` }}
                            >
                              <div className="relative flex items-center justify-center">
                                {/* Active Node Speech Bubble */}
                                {isCurrent && (
                                  <div className="absolute -top-12 z-20 flex flex-col items-center pointer-events-none">
                                    <div className="bg-white dark:bg-[#1E293B] border-2 border-[#E2E8F0] dark:border-[#334155] text-[#0066CC] dark:text-[#60B2FF] font-black uppercase text-xs px-3 py-1 rounded-xl shadow-sm tracking-wider flex items-center gap-1 whitespace-nowrap">
                                      <Play size={12} weight="fill" />
                                      <span>{t('MULAI', 'START')}</span>
                                    </div>
                                    <div className="w-0 h-0 border-x-4 border-x-transparent border-t-4 border-t-[#E2E8F0] dark:border-t-[#334155]" />
                                  </div>
                                )}

                                {/* Single clean solid outer ring aligned around the full 3D puck (including bottom lip) */}
                                {(isCurrent || isSelected) && (
                                  <div
                                    className={`absolute -top-2.5 -left-2.5 -right-2.5 -bottom-[15px] rounded-full pointer-events-none transition-opacity duration-150 ${
                                      isCurrent
                                        ? `border-[4px] ${themeStyle.ringBorder} ${isSelected ? 'opacity-100' : 'opacity-45'}`
                                        : 'border-[3px] border-[#1A8CFF]/80'
                                    }`}
                                  />
                                )}

                                {/* 3D Oval Token Button */}
                                <button
                                  type="button"
                                  onClick={() => handleNodeClick(level, unit)}
                                  aria-expanded={isSelected}
                                  aria-haspopup="dialog"
                                  className={`path-node-btn w-[78px] h-[70px] rounded-full flex items-center justify-center relative active:translate-y-[6px] active:shadow-none transition-all duration-75 select-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1A8CFF] ${nodeBg}`}
                                  aria-label={`Level ${level.id}: ${
                                    language === 'en' ? level.title.en : level.title.id
                                  }`}
                                >
                                  {/* Inner glossy reflection arc */}
                                  {(isUnlocked || isCompleted) && (
                                    <span className="w-9 h-3 bg-white/25 rounded-full absolute top-2 left-4 pointer-events-none" />
                                  )}

                                  {isCompleted ? (
                                    <Crown size={36} weight="fill" className="text-white drop-shadow-sm" />
                                  ) : isUnlocked ? (
                                    level.isUnitReview ? (
                                      <VideoCamera size={34} weight="fill" className="text-white drop-shadow-sm" />
                                    ) : (
                                      <Star size={34} weight="fill" className="text-white drop-shadow-sm" />
                                    )
                                  ) : (
                                    <Lock size={30} weight="bold" className="text-[#94A3B8] dark:text-[#64748B]" />
                                  )}
                                </button>
                              </div>

                              {/* Level ID Subtitle */}
                              <span className="text-xs font-black text-[#64748B] dark:text-[#94A3B8] mt-4 tracking-wide text-center max-w-[150px] sm:max-w-[190px] leading-tight">
                                {language === 'en' ? level.title.en : level.title.id}
                              </span>
                            </div>

                            {/* Interactive Node Card: floating overlay without parent stacking-context trap */}
                            <AnimatePresence initial={false}>
                              {isSelected && (
                                <div
                                  ref={popoverRef}
                                  style={{ zIndex: isSelected ? 40 : 30 }}
                                  className="node-popover-container absolute top-full left-1/2 -translate-x-1/2 mt-3 w-72 max-w-[calc(100vw-2rem)] scroll-mb-24"
                                >
                                  <motion.div
                                    role="dialog"
                                    aria-label={`Level ${level.id}`}
                                    style={{ transformOrigin: `calc(50% + ${offsetPx}px) -8px` }}
                                    initial={{ opacity: 0, scale: 0.88, y: -6 }}
                                    animate={{
                                      opacity: 1,
                                      scale: 1,
                                      y: 0,
                                      transition: {
                                        type: 'spring',
                                        stiffness: 520,
                                        damping: 34,
                                        mass: 0.7,
                                        opacity: { duration: 0.09, ease: 'easeOut' },
                                      },
                                    }}
                                    exit={{
                                      opacity: 0,
                                      scale: 0.92,
                                      y: -6,
                                      pointerEvents: 'none',
                                      transition: {
                                        duration: 0.13,
                                        ease: [0.4, 0, 1, 1],
                                        opacity: { duration: 0.1, delay: 0.02 },
                                      },
                                    }}
                                    className="relative bg-white dark:bg-[#1E293B] rounded-2xl border-2 border-[#E2E8F0] dark:border-[#334155] p-4 shadow-[0_12px_28px_rgba(15,23,42,0.16)] dark:shadow-[0_12px_28px_rgba(0,0,0,0.5)] text-center space-y-2.5"
                                  >
                                    {/* Top triangle arrow aligned to the clicked node center */}
                                    <div
                                      className="absolute -top-2 w-4 h-4 bg-white dark:bg-[#1E293B] border-t-2 border-l-2 border-[#E2E8F0] dark:border-[#334155] -translate-x-1/2 rotate-45 pointer-events-none"
                                      style={{ left: `calc(50% + ${offsetPx}px)` }}
                                    />

                                    {isUnlocked ? (
                                      <>
                                        <div className="space-y-1">
                                          <span
                                            className={`text-[11px] font-black uppercase px-2 py-0.5 rounded-lg ${
                                              isCompleted
                                                ? 'bg-[#FFF8DB] dark:bg-[#FFC800]/15 text-[#7A5600] dark:text-[#FFD43B]'
                                                : themeStyle.badgeClasses
                                            }`}
                                          >
                                            LEVEL {level.id}
                                          </span>
                                          <h3 className="font-black text-lg text-[#1E293B] dark:text-[#F8FAFC]">
                                            {language === 'en' ? level.title.en : level.title.id}
                                          </h3>
                                          <p className="text-xs font-extrabold text-[#64748B] dark:text-[#94A3B8]">
                                            {levelSummaryText}
                                          </p>
                                        </div>

                                        <DuoButton
                                          variant={themeStyle.ctaVariant}
                                          size="md"
                                          fullWidth
                                          onClick={() => navigate(`/lesson/${level.id}`)}
                                        >
                                          {isCompleted
                                            ? t('LATIHAN LAGI +10 XP', 'PRACTICE +10 XP')
                                            : t('MULAI +20 XP', 'START +20 XP')}
                                        </DuoButton>
                                      </>
                                    ) : (
                                      <>
                                        <div className="w-12 h-12 rounded-full bg-[#E2E8F0] dark:bg-[#162032] flex items-center justify-center text-[#94A3B8] dark:text-[#64748B] mx-auto">
                                          <Lock size={24} weight="bold" />
                                        </div>
                                        <div>
                                          <h4 className="font-black text-base text-[#1E293B] dark:text-[#F8FAFC]">
                                            Level {level.id} {t('Terkunci', 'Locked')}
                                          </h4>
                                          <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] mt-1 leading-relaxed">
                                            {t(
                                              'Selesaikan level sebelumnya di unit ini untuk membuka materi ini!',
                                              'Complete the previous level in this unit to unlock this lesson!'
                                            )}
                                          </p>
                                        </div>
                                        <DuoButton variant="white" size="md" fullWidth disabled>
                                          {t('TERKUNCI', 'LOCKED')}
                                        </DuoButton>
                                      </>
                                    )}
                                  </motion.div>
                                </div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>
              );
            })}
          </main>

          {/* Right Sidebar: Streak, Quests, Guest Profile */}
          <aside className="hidden lg:block w-80 shrink-0">
            <UserStatusCard />
          </aside>
        </div>
      </div>
    </div>
  );
};
