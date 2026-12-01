import type {
  UnitData,
  SignData,
  LevelData,
  ExerciseStep,
  PatuliModelCategory,
  SentenceData,
} from './types.ts';
import { buildWordBankOptions } from './utils/sentenceExercise.ts';

export const WORD_MODEL_LABELS = [
  'Kiri',
  'Kanan',
  'Atas',
  'Bawah',
  'Kamu',
  'Saya',
  'Siapa',
  'Mana',
  'Menulis',
  'Terima Kasih',
  'Sama-sama',
  'Apa',
  'Betul',
  'Salah',
  'Lagi',
  'Laki-laki',
  'Perempuan',
  'Sahabat',
  'Hubungan',
  'Cinta',
  'Kuat',
  'Waktu',
  'Ingin',
] as const;

function makeSign(
  modelCategory: PatuliModelCategory,
  unitId: string,
  roboflowClass: string,
  wordId: string,
  wordEn: string,
  hintId: string,
  hintEn: string,
  scenarioId: string,
  scenarioEn: string
): SignData {
  return {
    roboflowClass,
    modelCategory,
    unitId,
    wordId,
    wordEn,
    hintId,
    hintEn,
    scenarioId,
    scenarioEn,
  };
}

export const CURRICULUM: UnitData[] = [
  {
    id: 'unit-1',
    modelCategory: 'kata',
    theme: 'emerald',
    title: {
      id: 'Unit 1: Perkenalan & Identitas Diri',
      en: 'Unit 1: Introductions & Identity',
    },
    description: {
      id: 'Pelajari kata ganti & identitas diri lalu rangkai menjadi kalimat perkenalan BISINDO',
      en: 'Learn pronouns & identity signs, then chain them into BISINDO introduction sentences',
    },
    levels: [
      {
        id: '1.1',
        title: { id: 'Kata Ganti & Tanya Siapa', en: 'Pronouns & Who' },
        signs: [
          makeSign(
            'kata',
            'unit-1',
            'Saya',
            'Saya',
            'I / Me',
            'Kepalkan satu tangan di depan dada dengan punggung tangan menghadap kamera, lalu arahkan ibu jari menyentuh bagian tengah dada sendiri.',
            'Hold one fist in front of your chest with the back of your hand facing forward, pointing your thumb inward to touch the center of your chest.',
            'Memperkenalkan diri sendiri kepada teman baru',
            'Introducing yourself to a new friend'
          ),
          makeSign(
            'kata',
            'unit-1',
            'Kamu',
            'Kamu',
            'You',
            'Angkat satu tangan setinggi dada atas dan luruskan jari telunjuk menunjuk ke arah depan (lawan bicara/kamera), sementara empat jari lain mengepal.',
            'Raise one hand to upper-chest height and point your index finger straight forward toward the camera while keeping the other four fingers curled.',
            'Menunjuk atau menyapa lawan bicara secara langsung',
            'Addressing the person in front of you directly'
          ),
          makeSign(
            'kata',
            'unit-1',
            'Siapa',
            'Siapa',
            'Who',
            'Kepalkan satu tangan tepat di bawah dagu dengan ibu jari tegak menyentuh dagu bawah, lalu gerakkan ibu jari sedikit sambil memasang ekspresi bertanya.',
            'Hold one fist right beneath your chin with your thumb upright touching the underside of your chin, wiggling it slightly with a questioning expression.',
            'Menanyakan nama atau identitas seseorang yang baru datang',
            'Asking the name or identity of someone who just arrived'
          ),
        ],
      },
      {
        id: '1.2',
        title: { id: 'Identitas & Sahabat', en: 'Identity & Close Friend' },
        signs: [
          makeSign(
            'kata',
            'unit-1',
            'Laki-laki',
            'Laki-laki',
            'Man / Male',
            'Buka telapak tangan kanan dengan kelima jari rapat menghadap ke depan di samping pelipis atau dahi kanan, seperti menyentuh tepi topi.',
            'Hold your open right palm facing forward with fingers together beside your right temple/forehead, as if touching the brim of a cap.',
            'Menyebutkan saudara atau teman laki-laki',
            'Referring to a male friend or brother'
          ),
          makeSign(
            'kata',
            'unit-1',
            'Perempuan',
            'Perempuan',
            'Woman / Female',
            'Kepalkan satu tangan di samping pipi kanan bawah lalu angkat jari kelingking menyentuh dekat cuping telinga, seperti menunjukkan anting.',
            'Hold one fist beside your lower right cheek with your pinky raised near your earlobe, as if pointing to an earring.',
            'Menyebutkan teman atau anggota keluarga perempuan',
            'Referring to a female friend or family member'
          ),
          makeSign(
            'kata',
            'unit-1',
            'Sahabat',
            'Sahabat',
            'Close Friend',
            'Angkat kedua kepalan tangan miring berhadapan di depan dada, lalu kaitkan kedua jari kelingking saling mengunci di tengah.',
            'Bring both fists together diagonally in front of your chest and hook both pinky fingers together at the center.',
            'Memperkenalkan teman akrab yang sudah dekat',
            'Introducing a close friend'
          ),
        ],
      },
      {
        id: '1.3',
        title: { id: 'Rangkai Kalimat Perkenalan', en: 'Build Intro Sentences' },
        signs: [],
        sentences: [
          {
            id: 'u1-s1',
            signs: ['Kamu', 'Siapa'],
            meaningId: 'Siapa kamu?',
            meaningEn: 'Who are you?',
            hintId: 'Tunjuk lawan bicara (Kamu), lalu letakkan kepalan dengan ibu jari di bawah dagu (Siapa).',
            hintEn: 'Point forward (Kamu), then place your thumb-up fist beneath your chin (Siapa).',
          },
          {
            id: 'u1-s2',
            signs: ['Kamu', 'Laki-laki'],
            meaningId: 'Kamu laki-laki.',
            meaningEn: 'You are a man.',
            hintId: 'Mulai dengan menunjuk ke depan (Kamu), dilanjutkan telapak rapat di samping dahi (Laki-laki).',
            hintEn: 'Start by pointing forward (Kamu), followed by the open hand at your forehead (Laki-laki).',
          },
          {
            id: 'u1-s3',
            signs: ['Saya', 'Perempuan'],
            meaningId: 'Saya perempuan.',
            meaningEn: 'I am a woman.',
            hintId: 'Arahkan ibu jari ke dada tengah (Saya), lalu angkat kelingking di dekat cuping telinga (Perempuan).',
            hintEn: 'Point to your chest (Saya), then raise your pinky near your earlobe (Perempuan).',
          },
          {
            id: 'u1-s4',
            signs: ['Kamu', 'Sahabat', 'Saya'],
            meaningId: 'Kamu sahabat saya.',
            meaningEn: 'You are my close friend.',
            hintId: 'Rangkai tiga isyarat berurutan: Kamu -> Sahabat -> Saya.',
            hintEn: 'Chain three signs in sequence: Kamu -> Sahabat -> Saya.',
          },
        ],
      },
      {
        id: '1.4',
        title: { id: 'Ujian Unit Perkenalan', en: 'Introductions Unit Review' },
        isUnitReview: true,
        signs: [],
      },
    ],
  },
  {
    id: 'unit-2',
    modelCategory: 'kata',
    theme: 'blue',
    title: {
      id: 'Unit 2: Sopan Santun & Konfirmasi',
      en: 'Unit 2: Courtesy & Confirmation',
    },
    description: {
      id: 'Ungkapkan terima kasih, balasan sopan, pertanyaan, dan konfirmasi benar/salah',
      en: 'Express thanks, polite replies, questions, and true/false confirmation in sentences',
    },
    levels: [
      {
        id: '2.1',
        title: { id: 'Terima Kasih & Pertanyaan', en: 'Gratitude & What' },
        signs: [
          makeSign(
            'kata',
            'unit-2',
            'Terima Kasih',
            'Terima Kasih',
            'Thank You',
            'Buka satu telapak tangan dengan kelima jari rapat menghadap ke dalam, sentuhkan ujung jari di dekat dagu/bibir lalu gerakkan sedikit ke arah depan.',
            'Hold one flat open hand with fingers together facing inward, touch your fingertips near your chin/lips, and move the hand slightly forward.',
            'Mengucapkan apresiasi setelah dibantu seseorang',
            'Expressing gratitude after receiving help'
          ),
          makeSign(
            'kata',
            'unit-2',
            'Sama-sama',
            'Sama-sama',
            'You Are Welcome',
            'Angkat satu tangan setinggi dada dengan punggung tangan di atas: luruskan telunjuk dan jari tengah rapat menunjuk ke bawah, rentangkan ibu jari ke samping (jari manis dan kelingking dilipat), lalu gerakkan maju-mundur ringan.',
            'Hold one hand at chest height with the back of the hand up: point your index and middle fingers straight down together with your thumb extended sideways (ring and pinky folded), moving slightly back and forth.',
            'Membalas ucapan terima kasih dari teman',
            'Replying to a friend who just thanked you'
          ),
          makeSign(
            'kata',
            'unit-2',
            'Apa',
            'Apa',
            'What',
            'Buka satu telapak tangan menghadap ke depan-atas setinggi dada dengan kelima jari diregangkan santai, lalu goyangkan sedikit ke samping sambil memasang ekspresi bertanya.',
            'Open one palm facing forward and slightly up at chest height with all five fingers relaxed and spread, shaking it lightly sideways with a questioning look.',
            'Menanyakan benda atau hal yang sedang dibicarakan',
            'Asking what object or topic is being discussed'
          ),
        ],
      },
      {
        id: '2.2',
        title: { id: 'Konfirmasi Betul & Salah', en: 'Correct & Wrong' },
        signs: [
          makeSign(
            'kata',
            'unit-2',
            'Betul',
            'Betul',
            'Correct / True',
            'Kepalkan empat jari satu tangan dengan rapat di depan dada, lalu acungkan ibu jari tegak lurus ke atas (pose jempol).',
            'Curl four fingers of one hand into a fist in front of your chest and raise your thumb straight up (thumbs-up).',
            'Membenarkan jawaban atau pernyataan yang tepat',
            'Confirming that an answer or statement is right'
          ),
          makeSign(
            'kata',
            'unit-2',
            'Salah',
            'Salah',
            'Wrong / Incorrect',
            'Angkat satu tangan setinggi dada atas/leher, lipat tiga jari tengah (telunjuk, tengah, manis) ke dalam telapak sambil merentangkan ibu jari dan kelingking membentuk huruf Y, lalu goyangkan ke kiri-kanan.',
            'Raise one hand near upper-chest/neck height, fold your three middle fingers into your palm while extending your thumb and pinky in a Y shape, and rock it side to side.',
            'Memberi tahu bahwa pilihan atau jawaban masih keliru',
            'Indicating that a choice or answer is incorrect'
          ),
        ],
      },
      {
        id: '2.3',
        title: { id: 'Kalimat Sopan & Konfirmasi', en: 'Courtesy & Confirm Sentences' },
        signs: [],
        sentences: [
          {
            id: 'u2-s1',
            signs: ['Terima Kasih', 'Sahabat'],
            meaningId: 'Terima kasih, sahabat.',
            meaningEn: 'Thank you, close friend.',
            hintId: 'Ucapkan Terima Kasih terlebih dahulu, lalu kaitkan jari kelingking kedua tangan (Sahabat).',
            hintEn: 'Sign Terima Kasih first, then hook both pinky fingers together (Sahabat).',
          },
          {
            id: 'u2-s2',
            signs: ['Kamu', 'Betul'],
            meaningId: 'Kamu betul.',
            meaningEn: 'You are right.',
            hintId: 'Tunjuk lawan bicara (Kamu), lalu acungkan jempol di depan dada (Betul).',
            hintEn: 'Point forward (Kamu), then give a thumbs-up at chest height (Betul).',
          },
          {
            id: 'u2-s3',
            signs: ['Saya', 'Salah'],
            meaningId: 'Saya salah.',
            meaningEn: 'I was wrong.',
            hintId: 'Tunjuk dada sendiri (Saya), dilanjutkan tangan bentuk huruf Y digoyangkan (Salah).',
            hintEn: 'Point to your chest (Saya), followed by the Y-hand gesture (Salah).',
          },
          {
            id: 'u2-s4',
            signs: ['Kamu', 'Apa'],
            meaningId: 'Apa kabar kamu / ada apa denganmu?',
            meaningEn: 'What about you?',
            hintId: 'Tunjuk ke depan (Kamu), diikuti satu telapak terbuka bertanya (Apa).',
            hintEn: 'Point forward (Kamu), followed by the open questioning palm (Apa).',
          },
          {
            id: 'u2-s5',
            signs: ['Terima Kasih', 'Sama-sama'],
            meaningId: 'Terima kasih, sama-sama.',
            meaningEn: 'Thank you, you are welcome.',
            hintId: 'Latih alur sapaan sopan: Terima Kasih lalu dua jari menunjuk ke bawah di depan dada (Sama-sama).',
            hintEn: 'Practice the polite exchange: Terima Kasih then two downward fingers at chest height (Sama-sama).',
          },
        ],
      },
      {
        id: '2.4',
        title: { id: 'Ujian Unit Sopan Santun', en: 'Courtesy Unit Review' },
        isUnitReview: true,
        signs: [],
      },
    ],
  },
  {
    id: 'unit-3',
    modelCategory: 'kata',
    theme: 'gold',
    title: {
      id: 'Unit 3: Arah & Lokasi',
      en: 'Unit 3: Directions & Location',
    },
    description: {
      id: 'Tanyakan letak dan rangkai petunjuk arah kiri, kanan, atas, dan bawah',
      en: 'Ask where things are and chain left, right, up, and down direction signs',
    },
    levels: [
      {
        id: '3.1',
        title: { id: 'Mana, Kiri & Kanan', en: 'Where, Left & Right' },
        signs: [
          makeSign(
            'kata',
            'unit-3',
            'Mana',
            'Mana',
            'Where / Which',
            'Angkat satu tangan mendatar di depan dada dengan telapak menghadap ke bawah dan jari-jari terbuka melebar, lalu goyangkan mendatar ke kiri dan kanan seperti mencari letak sesuatu.',
            'Hold one hand flat in front of your chest with your palm facing down and fingers spread wide, waving it horizontally side to side as if searching for where something is.',
            'Menanyakan letak suatu tempat atau keberadaan seseorang',
            'Asking where a person or place is located'
          ),
          makeSign(
            'kata',
            'unit-3',
            'Kiri',
            'Kiri',
            'Left',
            'Angkat satu telapak tangan terbuka di depan dada dengan jari-jari rapat dan ibu jari di atas, arahkan ujung jari menunjuk lurus ke sisi kiri tubuh.',
            'Hold one flat open hand at chest height with fingers together and thumb on top, pointing your fingertips clearly toward your left side.',
            'Memberi petunjuk belok ke arah kiri',
            'Giving directions to go left'
          ),
          makeSign(
            'kata',
            'unit-3',
            'Kanan',
            'Kanan',
            'Right',
            'Angkat satu tangan terbuka di depan dada lalu arahkan jari-jari tangan menunjuk jelas ke sisi kanan tubuh.',
            'Raise one open hand in front of your chest and angle your fingers clearly toward your right side.',
            'Memberi petunjuk arah ke sebelah kanan',
            'Directing someone toward the right side'
          ),
        ],
      },
      {
        id: '3.2',
        title: { id: 'Posisi Atas & Bawah', en: 'Up & Down Positions' },
        signs: [
          makeSign(
            'kata',
            'unit-3',
            'Atas',
            'Atas',
            'Up / Above',
            'Angkat lengan bawah secara tegak di depan dada/bahu, lalu buka telapak tangan mendatar menghadap ke atas di puncaknya untuk menunjukkan posisi di bagian atas.',
            'Raise your forearm vertically at chest/shoulder height with your open palm angled flat and facing upward at the top to indicate an upper position.',
            'Menunjuk lantai atas atau benda di tempat tinggi',
            'Indicating an upper floor or high shelf'
          ),
          makeSign(
            'kata',
            'unit-3',
            'Bawah',
            'Bawah',
            'Down / Below',
            'Arahkan satu telapak tangan terbuka menghadap ke bawah setinggi perut/dada bawah dengan jari-jari miring ke bawah, lalu tekan perlahan ke arah bawah.',
            'Hold one open hand palm-down at lower-chest/stomach level with fingers angled downward, pressing slightly down.',
            'Menunjuk benda atau lantai yang berada di bawah',
            'Indicating an object or floor located down below'
          ),
        ],
      },
      {
        id: '3.3',
        title: { id: 'Rangkai Petunjuk Arah', en: 'Chain Direction Sentences' },
        signs: [],
        sentences: [
          {
            id: 'u3-s1',
            signs: ['Kamu', 'Mana'],
            meaningId: 'Di mana kamu?',
            meaningEn: 'Where are you?',
            hintId: 'Tunjuk lawan bicara (Kamu), lalu goyangkan telapak menghadap bawah ke samping (Mana).',
            hintEn: 'Point forward (Kamu), then wave your palm-down hand side to side (Mana).',
          },
          {
            id: 'u3-s2',
            signs: ['Kamu', 'Kanan'],
            meaningId: 'Kamu ke kanan.',
            meaningEn: 'You go right.',
            hintId: 'Mulai dengan menunjuk ke depan (Kamu), lalu arahkan tangan ke sisi kanan (Kanan).',
            hintEn: 'Start by pointing forward (Kamu), then direct your hand to the right (Kanan).',
          },
          {
            id: 'u3-s3',
            signs: ['Saya', 'Kiri'],
            meaningId: 'Saya ke kiri.',
            meaningEn: 'I go left.',
            hintId: 'Tunjuk dada sendiri (Saya), lalu arahkan telapak tangan ke sisi kiri (Kiri).',
            hintEn: 'Point to your chest (Saya), then direct your hand to the left (Kiri).',
          },
          {
            id: 'u3-s4',
            signs: ['Kiri', 'Atas'],
            meaningId: 'Kiri lalu atas.',
            meaningEn: 'Left, then up.',
            hintId: 'Gabungkan dua arah berurutan: Kiri -> Atas.',
            hintEn: 'Chain two directions in order: Kiri -> Atas.',
          },
          {
            id: 'u3-s5',
            signs: ['Kanan', 'Bawah'],
            meaningId: 'Kanan lalu bawah.',
            meaningEn: 'Right, then down.',
            hintId: 'Gabungkan dua arah berurutan: Kanan -> Bawah.',
            hintEn: 'Chain two directions in order: Kanan -> Bawah.',
          },
        ],
      },
      {
        id: '3.4',
        title: { id: 'Ujian Unit Arah & Lokasi', en: 'Directions Unit Review' },
        isUnitReview: true,
        signs: [],
      },
    ],
  },
  {
    id: 'unit-4',
    modelCategory: 'kata',
    theme: 'violet',
    title: {
      id: 'Unit 4: Aktivitas, Keinginan & Perasaan',
      en: 'Unit 4: Actions, Desires & Feelings',
    },
    description: {
      id: 'Rangkai kalimat tentang menulis, waktu, keinginan, cinta, kekuatan, dan hubungan',
      en: 'Chain sentences about writing, time, desires, love, strength, and connection',
    },
    levels: [
      {
        id: '4.1',
        title: { id: 'Ingin, Menulis & Lagi', en: 'Want, Write & Again' },
        signs: [
          makeSign(
            'kata',
            'unit-4',
            'Ingin',
            'Ingin',
            'Want / Wish',
            'Buka satu tangan menghadap ke atas-dalam di depan dada dengan kelima jari agak melengkung renggang (seperti hendak meraih sesuatu), lalu tarik perlahan ke arah dada.',
            'Hold one open hand facing upward and inward at chest height with all five fingers slightly curved apart (as if reaching for something), drawing it gently toward your chest.',
            'Menyampaikan keinginan untuk mempelajari hal baru',
            'Expressing a desire to learn something new'
          ),
          makeSign(
            'kata',
            'unit-4',
            'Menulis',
            'Menulis',
            'Write',
            'Buka telapak tangan kiri mendatar menghadap ke atas sebagai alas kertas, lalu pertemukan ujung ibu jari dan telunjuk tangan kanan seperti memegang pena dan gerakkan menulis di atasnya.',
            'Hold your flat left palm facing upward like paper, pinch your right thumb and index finger together like holding a pen, and move them across your left palm.',
            'Mencatat materi pelajaran di buku catatan',
            'Taking notes during a study session'
          ),
          makeSign(
            'kata',
            'unit-4',
            'Lagi',
            'Lagi',
            'Again / More',
            'Arahkan punggung satu tangan ke atas setinggi dada, luruskan jari telunjuk dan jari tengah menunjuk ke bawah (membentuk huruf V terbalik) dengan jari lain dilipat, lalu ayunkan sedikit ke bawah.',
            'Hold one hand at chest height with the back of the hand up, point your index and middle fingers downward in an inverted V while folding the other fingers, and dip slightly down.',
            'Meminta pengulangan gerakan sekali lagi',
            'Asking to repeat an action one more time'
          ),
        ],
      },
      {
        id: '4.2',
        title: { id: 'Waktu, Cinta, Kuat & Hubungan', en: 'Time, Love, Strong & Bond' },
        signs: [
          makeSign(
            'kata',
            'unit-4',
            'Waktu',
            'Waktu',
            'Time',
            'Bentangkan lengan bawah kiri mendatar di depan dada, lalu ketukkan ujung jari telunjuk tangan kanan ke punggung pergelangan tangan kiri seperti menunjuk jam tangan.',
            'Hold your left forearm horizontally across your chest and tap the back of your left wrist with your right index fingertip, as if pointing to a wristwatch.',
            'Mengingatkan jadwal atau waktu pertemuan',
            'Reminding someone of a meeting time or schedule'
          ),
          makeSign(
            'kata',
            'unit-4',
            'Cinta',
            'Cinta',
            'Love',
            'Angkat kedua tangan di depan dada, lengkungkan keempat jari kedua tangan hingga ujungnya bertemu di atas dan satukan kedua ujung ibu jari di bawah membentuk simbol hati menghadap kamera.',
            'Raise both hands in front of your chest, curve your fingers together at the top, and join both thumb tips at the bottom to form a heart shape facing the camera.',
            'Mengungkapkan rasa sayang kepada keluarga dan sahabat',
            'Expressing affection for family and close friends'
          ),
          makeSign(
            'kata',
            'unit-4',
            'Kuat',
            'Kuat',
            'Strong',
            'Tekuk siku satu lengan ke atas di samping bahu dan kepalkan tangan dengan tegas menghadap ke dalam, seperti memamerkan otot lengan yang kuat.',
            'Bend one elbow upward beside your shoulder and clench your fist firmly facing inward, like flexing a strong bicep.',
            'Memberi semangat agar tetap tangguh dan kuat',
            'Encouraging someone to stay strong'
          ),
          makeSign(
            'kata',
            'unit-4',
            'Hubungan',
            'Hubungan',
            'Connection / Relation',
            'Kepalkan kedua tangan berhadapan secara mendatar di depan dada, lalu rentangkan kedua ibu jari lurus ke tengah hingga ujungnya saling bertemu.',
            'Hold both fists horizontally facing each other in front of your chest with both thumbs extended inward so their tips meet at the center.',
            'Menjelaskan keterkaitan atau ikatan persahabatan',
            'Describing a bond or connection between people'
          ),
        ],
      },
      {
        id: '4.3',
        title: { id: 'Rangkai Kalimat Ekspresif', en: 'Build Expressive Sentences' },
        signs: [],
        sentences: [
          {
            id: 'u4-s1',
            signs: ['Saya', 'Ingin', 'Menulis'],
            meaningId: 'Saya ingin menulis.',
            meaningEn: 'I want to write.',
            hintId: 'Rangkai berurutan: Saya -> Ingin -> Menulis.',
            hintEn: 'Chain in sequence: Saya -> Ingin -> Menulis.',
          },
          {
            id: 'u4-s2',
            signs: ['Menulis', 'Lagi'],
            meaningId: 'Menulis lagi.',
            meaningEn: 'Write again.',
            hintId: 'Peragakan gerakan pena di telapak (Menulis), lalu dua jari V terbalik ke bawah (Lagi).',
            hintEn: 'Perform the writing gesture (Menulis), then point two fingers downward in an inverted V (Lagi).',
          },
          {
            id: 'u4-s3',
            signs: ['Saya', 'Cinta', 'Sahabat'],
            meaningId: 'Saya cinta sahabat.',
            meaningEn: 'I love my close friend.',
            hintId: 'Rangkai tiga isyarat: Saya -> Cinta -> Sahabat.',
            hintEn: 'Chain three signs: Saya -> Cinta -> Sahabat.',
          },
          {
            id: 'u4-s4',
            signs: ['Kamu', 'Kuat'],
            meaningId: 'Kamu kuat.',
            meaningEn: 'You are strong.',
            hintId: 'Tunjuk ke depan (Kamu), lalu kepalkan lengan setinggi bahu (Kuat).',
            hintEn: 'Point forward (Kamu), then flex a clenched fist at shoulder height (Kuat).',
          },
          {
            id: 'u4-s5',
            signs: ['Hubungan', 'Sahabat', 'Kuat'],
            meaningId: 'Hubungan sahabat yang kuat.',
            meaningEn: 'A strong friendship bond.',
            hintId: 'Rangkai tiga isyarat: Hubungan -> Sahabat -> Kuat.',
            hintEn: 'Chain three signs: Hubungan -> Sahabat -> Kuat.',
          },
          {
            id: 'u4-s6',
            signs: ['Ingin', 'Waktu', 'Lagi'],
            meaningId: 'Ingin waktu lagi.',
            meaningEn: 'Want more time.',
            hintId: 'Rangkai tiga isyarat: Ingin -> Waktu -> Lagi.',
            hintEn: 'Chain three signs: Ingin -> Waktu -> Lagi.',
          },
        ],
      },
      {
        id: '4.4',
        title: { id: 'Ujian Akhir Kata & Kalimat', en: 'Actions & Feelings Review' },
        isUnitReview: true,
        signs: [],
      },
    ],
  },
];

export const ABJAD_SIGNS: SignData[] = [
  makeSign('abjad', 'characters-abjad', 'A', 'Huruf A', 'Letter A', 'Pertemukan ujung jari telunjuk kedua tangan miring membentuk puncak segitiga huruf A, lalu satukan kedua ibu jari secara mendatar di bagian tengahnya.', 'Join the index fingertips of both hands at an angle to form the peak of an A, with both thumbs meeting horizontally across the middle.', 'Mengeja huruf pertama nama atau kata yang diawali A', 'Fingerspelling the first letter A'),
  makeSign('abjad', 'characters-abjad', 'B', 'Huruf B', 'Letter B', 'Tegakkan jari telunjuk satu tangan lurus ke atas sebagai tiang vertikal, lalu lengkungkan telunjuk dan jari tengah tangan lainnya menempel di sisi tiang membentuk dua perut huruf B.', 'Hold one index finger straight up as a vertical stem while curving the index and middle fingers of the other hand against it to form the two loops of B.', 'Mengeja huruf B dalam kata BISINDO', 'Fingerspelling the letter B'),
  makeSign('abjad', 'characters-abjad', 'C', 'Huruf C', 'Letter C', 'Lengkungkan ibu jari dan jari telunjuk satu tangan menghadap ke samping di depan dada sehingga membentuk busur terbuka menyerupai huruf C.', 'Curve your thumb and index finger of one hand sideways at chest height to form a clear open C arc.', 'Mengeja huruf C di depan kamera', 'Showing the letter C to the camera'),
  makeSign('abjad', 'characters-abjad', 'D', 'Huruf D', 'Letter D', 'Tegakkan jari telunjuk kiri sebagai garis lurus vertikal, lalu tempelkan lengkungan ibu jari dan telunjuk tangan kanan pada sisi tiang membentuk perut huruf D.', 'Hold your left index finger straight up as a stem and touch a curved C-shape from your right thumb and index finger against it to form D.', 'Mengeja huruf D pada nama atau kata', 'Fingerspelling the letter D'),
  makeSign('abjad', 'characters-abjad', 'E', 'Huruf E', 'Letter E', 'Arahkan satu tangan menyamping di depan dada, rentangkan jari telunjuk, tengah, dan manis sejajar mendatar membentuk tiga garis huruf E (ibu jari dan kelingking dilipat).', 'Point three parallel fingers (index, middle, ring) horizontally sideways at chest height to form the three bars of E while folding your thumb and pinky.', 'Mengeja huruf vokal E', 'Fingerspelling the vowel E'),
  makeSign('abjad', 'characters-abjad', 'F', 'Huruf F', 'Letter F', 'Tegakkan jari telunjuk satu tangan sebagai tiang vertikal, lalu tempelkan jari telunjuk dan jari tengah tangan lainnya secara mendatar di bagian atas tiang membentuk dua garis kepala huruf F.', 'Hold one index finger upright as a vertical stem and lay the index and middle fingers of the other hand horizontally across the upper part to form F.', 'Mengeja huruf F dalam ejaan jari', 'Fingerspelling the letter F'),
  makeSign('abjad', 'characters-abjad', 'G', 'Huruf G', 'Letter G', 'Bentuk lengkungan huruf C menyamping dengan satu tangan di depan dada, lalu letakkan ujung jari telunjuk tangan lainnya mendatar di bibir bawah lengkungan sebagai kait dalam huruf G.', 'Form a sideways C arc with one hand at chest height and rest the index fingertip of your other hand horizontally at the lower lip of the curve to form G.', 'Mengeja huruf G pada nama tempat', 'Fingerspelling the letter G'),
  makeSign('abjad', 'characters-abjad', 'H', 'Huruf H', 'Letter H', 'Tegakkan kedua jari telunjuk kiri dan kanan sejajar sebagai dua tiang vertikal, lalu pertemukan kedua jari tengah mendatar di tengahnya sebagai palang huruf H.', 'Hold both index fingers upright in parallel as two posts while touching your middle fingers horizontally between them as the crossbar of H.', 'Mengeja huruf H dalam kata', 'Fingerspelling the letter H'),
  makeSign('abjad', 'characters-abjad', 'I', 'Huruf I', 'Letter I', 'Kepalkan empat jari satu tangan dengan rapat di depan bahu/dada dan tegakkan jari kelingking lurus ke atas menghadap kamera.', 'Curl four fingers of one hand into your palm at chest/shoulder height and raise your pinky straight up facing the camera.', 'Mengeja huruf vokal I', 'Fingerspelling the vowel I'),
  makeSign('abjad', 'characters-abjad', 'J', 'Huruf J', 'Letter J', 'Kepalkan empat jari satu tangan dengan jari kelingking terentang, lalu gerakkan kelingking turun dan melengkung ke samping di depan dada membentuk kail huruf J.', 'Extend your pinky from a closed fist and trace a downward curve sideways in front of your chest like the hook of a J.', 'Mengeja huruf J pada awal kata', 'Fingerspelling the letter J'),
  makeSign('abjad', 'characters-abjad', 'K', 'Huruf K', 'Letter K', 'Tegakkan jari telunjuk kiri lurus ke atas sebagai tiang, lalu tempelkan sudut buku jari telunjuk dan jari tengah kanan yang terbuka membentuk cabang miring huruf K.', 'Hold your left index finger straight up as a stem and press the angled V of your right index and middle fingers against its center to form K.', 'Mengeja huruf K dalam percakapan', 'Fingerspelling the letter K'),
  makeSign('abjad', 'characters-abjad', 'L', 'Huruf L', 'Letter L', 'Angkat satu tangan menghadap kamera, tegakkan jari telunjuk lurus ke atas dan rentangkan ibu jari ke samping membentuk sudut siku-siku huruf L (tiga jari lain dilipat).', 'Hold one hand facing the camera with your index finger straight up and thumb extended sideways in a 90-degree L shape while folding the other three fingers.', 'Mengeja huruf L dengan satu tangan', 'Fingerspelling the letter L'),
  makeSign('abjad', 'characters-abjad', 'M', 'Huruf M', 'Letter M', 'Buka telapak tangan kiri menghadap depan sebagai alas, lalu tempelkan tiga jari tangan kanan (telunjuk, tengah, manis) merapat serong di atasnya membentuk tiga kaki huruf M.', 'Hold your open left palm up as a base and place three fingers of your right hand (index, middle, ring) diagonally across it to form the three legs of M.', 'Mengeja huruf M pada nama', 'Fingerspelling the letter M'),
  makeSign('abjad', 'characters-abjad', 'N', 'Huruf N', 'Letter N', 'Buka telapak tangan kiri sebagai alas, lalu tempelkan dua jari tangan kanan (telunjuk dan tengah) merapat serong di atasnya membentuk dua kaki huruf N.', 'Hold your open left palm as a base and place two fingers of your right hand (index and middle) diagonally across it to form the two legs of N.', 'Mengeja huruf N dalam kata', 'Fingerspelling the letter N'),
  makeSign('abjad', 'characters-abjad', 'O', 'Huruf O', 'Letter O', 'Pertemukan ujung jari telunjuk dan ujung ibu jari satu tangan hingga membentuk lingkaran bulat penuh huruf O menghadap kamera.', 'Touch the tip of your index finger to the tip of your thumb on one hand to form a round O ring clearly visible to the camera.', 'Mengeja huruf vokal O', 'Fingerspelling the vowel O'),
  makeSign('abjad', 'characters-abjad', 'P', 'Huruf P', 'Letter P', 'Tegakkan jari telunjuk satu tangan lurus ke atas sebagai tiang, lalu tempelkan lengkungan ibu jari dan telunjuk tangan lainnya di ujung atas tiang membentuk kepala huruf P.', 'Hold one index finger straight up as a stem and curve the thumb and index finger of your other hand against its top tip to form the loop of P.', 'Mengeja huruf P dengan dua tangan', 'Fingerspelling the letter P'),
  makeSign('abjad', 'characters-abjad', 'Q', 'Huruf Q', 'Letter Q', 'Bentuk lingkaran huruf O menggunakan ibu jari dan telunjuk satu tangan, lalu tempelkan jari telunjuk tangan lainnya menyilang miring di bagian bawah lingkaran sebagai ekor huruf Q.', 'Form an O ring with the thumb and index finger of one hand, then place the index finger of your other hand diagonally across the bottom edge as the tail of Q.', 'Mengeja huruf Q secara jelas', 'Fingerspelling the letter Q'),
  makeSign('abjad', 'characters-abjad', 'R', 'Huruf R', 'Letter R', 'Tegakkan jari telunjuk satu tangan lurus ke atas, lalu lengkungkan ibu jari dan jari tengah menempel di sisi tengah telunjuk membentuk lekuk huruf R kecil menghadap kamera.', 'Raise one index finger straight up and curve your thumb and middle finger against the side of the index finger to form the hook of a lowercase r.', 'Mengeja huruf R pada nama', 'Fingerspelling the letter R'),
  makeSign('abjad', 'characters-abjad', 'S', 'Huruf S', 'Letter S', 'Bentuk lengkungan huruf C pada kedua tangan lalu kaitkan ujung lengkungan atas dan bawah secara berlawanan di depan dada sehingga membentuk alur huruf S.', 'Shape both hands into C curves facing opposite directions and touch them stacked together at chest height to trace an S.', 'Mengeja huruf S dalam kata', 'Fingerspelling the letter S'),
  makeSign('abjad', 'characters-abjad', 'T', 'Huruf T', 'Letter T', 'Tegakkan jari telunjuk satu tangan secara vertikal, lalu letakkan jari telunjuk tangan lainnya melintang rata tepat di atas ujungnya membentuk huruf T.', 'Hold one index finger vertically and lay the index finger of your other hand flat horizontally across its tip to form a T.', 'Mengeja huruf T dengan dua jari', 'Fingerspelling the letter T'),
  makeSign('abjad', 'characters-abjad', 'U', 'Huruf U', 'Letter U', 'Lipat tiga jari tengah satu tangan ke dalam telapak, lalu rentangkan ibu jari dan kelingking mengarah ke atas sehingga lekukan di tengahnya membentuk cekungan huruf U menghadap kamera.', 'Fold the three middle fingers of one hand into your palm while raising your thumb and pinky upward so the curve between them forms a U facing the camera.', 'Mengeja huruf vokal U', 'Fingerspelling the vowel U'),
  makeSign('abjad', 'characters-abjad', 'V', 'Huruf V', 'Letter V', 'Kepalkan ibu jari, jari manis, dan kelingking satu tangan, lalu acungkan jari telunjuk dan jari tengah terbuka melebar membentuk sudut huruf V menghadap kamera.', 'Fold your thumb, ring, and pinky fingers while extending your index and middle fingers apart in a clear V shape facing the camera.', 'Mengeja huruf V di depan kamera', 'Fingerspelling the letter V'),
  makeSign('abjad', 'characters-abjad', 'W', 'Huruf W', 'Letter W', 'Bentuk sudut huruf L pada kedua tangan (ibu jari dan telunjuk terbuka), lalu pertemukan kedua ujung ibu jari di tengah dada sehingga kedua telunjuk dan ibu jari membentuk huruf W.', 'Form an L shape with the thumb and index finger on both hands, then touch both thumb tips together at chest center to outline a wide W.', 'Mengeja huruf W dengan dua tangan', 'Fingerspelling the letter W'),
  makeSign('abjad', 'characters-abjad', 'X', 'Huruf X', 'Letter X', 'Luruskan jari telunjuk pada kedua tangan sementara jari lain mengepal, lalu silangkan kedua telunjuk tegak lurus di depan dada membentuk tanda huruf X.', 'Extend both index fingers with other fingers curled and cross them diagonally over each other at chest height to form an X.', 'Mengeja huruf X dengan menyilangkan telunjuk', 'Fingerspelling the letter X'),
  makeSign('abjad', 'characters-abjad', 'Y', 'Huruf Y', 'Letter Y', 'Buka sudut antara ibu jari dan telunjuk satu tangan menghadap ke atas sebagai cabang V, lalu tempelkan jari telunjuk tangan lainnya tegak di bawah sudut tersebut sebagai tiang huruf Y.', 'Spread the thumb and index finger of one hand upward as the upper fork and place your other index finger vertically beneath the notch as the stem of Y.', 'Mengeja huruf Y dengan dua tangan', 'Fingerspelling the letter Y'),
  makeSign('abjad', 'characters-abjad', 'Z', 'Huruf Z', 'Letter Z', 'Angkat lengan bawah tegak dengan siku ditekuk di samping tubuh, lalu tekuk telapak tangan rata mendatar ke samping di puncaknya sehingga lengan dan telapak membentuk sudut zig-zag huruf Z.', 'Hold your forearm upright from a bent elbow and angle your flat open hand horizontally at the wrist so your hand, forearm, and elbow outline a Z.', 'Mengeja huruf terakhir Z', 'Fingerspelling the final letter Z'),
];

export const ANGKA_SIGNS: SignData[] = [
  makeSign('angka', 'characters-angka', 'Nol', 'Nol (0)', 'Zero (0)', 'Pertemukan ujung keempat jari satu tangan dengan ujung ibu jari membentuk lingkaran bulat penuh menyerupai angka 0 di depan dada.', 'Touch your fingertips to your thumb tip on one hand to form a closed round zero (0) ring in front of your chest.', 'Menyebutkan angka nol atau skor awal', 'Signing zero or a starting score'),
  makeSign('angka', 'characters-angka', 'Satu', 'Satu (1)', 'One (1)', 'Tegakkan jari telunjuk satu tangan lurus ke atas di depan dada sementara ibu jari dan tiga jari lainnya mengepal rapat menghadap kamera.', 'Raise one index finger straight up at chest height while curling your thumb and remaining three fingers into your palm facing the camera.', 'Memesan satu porsi makanan atau menunjuk urutan pertama', 'Ordering one item or indicating first place'),
  makeSign('angka', 'characters-angka', 'Dua', 'Dua (2)', 'Two (2)', 'Acungkan jari telunjuk dan jari tengah satu tangan terbuka membentuk huruf V menghadap kamera di depan dada, sementara ibu jari, manis, dan kelingking dilipat.', 'Extend your index and middle fingers in a V shape facing the camera at chest height while folding your thumb, ring, and pinky fingers.', 'Menunjukkan jumlah dua buah atau dua orang', 'Indicating a quantity of two items or people'),
  makeSign('angka', 'characters-angka', 'Tiga', 'Tiga (3)', 'Three (3)', 'Tegakkan tiga jari tengah (telunjuk, tengah, manis) lurus ke atas di depan dada sementara ibu jari menahan jari kelingking yang dilipat di telapak tangan.', 'Extend three fingers (index, middle, ring) straight upward at chest height while your thumb holds down your folded pinky.', 'Menghitung langkah ketiga dalam latihan', 'Counting the third step in an exercise'),
  makeSign('angka', 'characters-angka', 'Empat', 'Empat (4)', 'Four (4)', 'Rentangkan keempat jari (telunjuk, tengah, manis, kelingking) lurus ke atas di depan dada dengan ibu jari dilipat merapat ke telapak tangan.', 'Extend four fingers (index through pinky) straight up at chest height with your thumb folded across your palm.', 'Menyebutkan empat kursi atau pukul empat sore', 'Signing four chairs or four o\'clock'),
  makeSign('angka', 'characters-angka', 'Lima', 'Lima (5)', 'Five (5)', 'Buka kelima jari satu tangan lebar-lebar menghadap lurus ke arah kamera setinggi dada.', 'Spread all five fingers of one hand wide open facing directly toward the camera at chest height.', 'Menunjukkan angka lima atau lima menit istirahat', 'Showing the number five or a five-minute break'),
  makeSign('angka', 'characters-angka', 'Enam', 'Enam (6)', 'Six (6)', 'Angkat kedua tangan berdampingan setinggi dada: buka kelima jari pada satu tangan (5) dan acungkan ibu jari tegak pada tangan sebelahnya (1).', 'Raise both hands side by side at chest height: spread all 5 fingers on one hand and give a thumbs-up (1) on the other hand.', 'Menunjukkan angka enam (5 + 1) dalam hitungan', 'Indicating the number six (5 + 1) while counting'),
  makeSign('angka', 'characters-angka', 'Tujuh', 'Tujuh (7)', 'Seven (7)', 'Angkat kedua tangan berdampingan setinggi dada: buka kelima jari pada satu tangan (5) dan rentangkan dua jari (ibu jari dan telunjuk) pada tangan sebelahnya (2).', 'Raise both hands side by side at chest height: show 5 open fingers on one hand and extend 2 fingers (thumb and index) on the other hand.', 'Menyebutkan tujuh hari dalam satu minggu', 'Referring to the seven days in a week'),
  makeSign('angka', 'characters-angka', 'Delapan', 'Delapan (8)', 'Eight (8)', 'Angkat kedua tangan berdampingan setinggi dada: buka kelima jari pada satu tangan (5) dan rentangkan tiga jari (ibu jari, telunjuk, tengah) pada tangan sebelahnya (3).', 'Raise both hands side by side at chest height: show 5 open fingers on one hand and extend 3 fingers (thumb, index, middle) on the other hand.', 'Menunjukkan pukul delapan pagi saat mulai belajar', 'Indicating eight o\'clock in the morning'),
  makeSign('angka', 'characters-angka', 'Sembilan', 'Sembilan (9)', 'Nine (9)', 'Angkat kedua tangan berdampingan setinggi dada: buka kelima jari pada satu tangan (5) dan rentangkan empat jari tanpa ibu jari pada tangan sebelahnya (4).', 'Raise both hands side by side at chest height: show 5 open fingers on one hand and 4 extended fingers (thumb folded) on the other hand.', 'Menghitung angka sembilan sebelum mencapai sepuluh', 'Counting nine right before reaching ten'),
  makeSign('angka', 'characters-angka', 'Sepuluh', 'Sepuluh (10)', 'Ten (10)', 'Angkat kedua telapak tangan terbuka berdampingan setinggi dada dengan kesepuluh jari direntangkan menghadap kamera (5 + 5).', 'Raise both open palms side by side at chest height with all ten fingers spread wide facing the camera (5 + 5).', 'Memberikan nilai sempurna sepuluh dari sepuluh', 'Giving a perfect score of ten out of ten'),
];

export const LEARN_SIGNS: SignData[] = CURRICULUM.flatMap(unit =>
  unit.levels.flatMap(lvl => lvl.signs)
);

// All 60 flattened signs (23 Kata + 26 Abjad + 11 Angka)
export const ALL_SIGNS: SignData[] = [
  ...LEARN_SIGNS,
  ...ABJAD_SIGNS,
  ...ANGKA_SIGNS,
];

export function getSignByClass(roboflowClass: string): SignData | undefined {
  const normalized = roboflowClass.trim().toLowerCase();
  return ALL_SIGNS.find(s => s.roboflowClass.trim().toLowerCase() === normalized);
}

export function getCharacterSigns(category: 'abjad' | 'angka'): SignData[] {
  return category === 'abjad' ? ABJAD_SIGNS : ANGKA_SIGNS;
}

export function getUnitSigns(unitId: string): SignData[] {
  const unit = CURRICULUM.find(u => u.id === unitId);
  if (!unit) return [];
  return unit.levels.flatMap(lvl => lvl.signs);
}

export function getUnitSentences(unitId: string): SentenceData[] {
  const unit = CURRICULUM.find(u => u.id === unitId);
  if (!unit) return [];
  return unit.levels.flatMap(lvl => lvl.sentences ?? []);
}

export function getSignsUpToUnit(unitId: string): SignData[] {
  const collected: SignData[] = [];
  for (const unit of CURRICULUM) {
    collected.push(...getUnitSigns(unit.id));
    if (unit.id === unitId) break;
  }
  return collected.length > 0 ? collected : LEARN_SIGNS;
}

export function getLevelById(levelId: string): { level: LevelData; unit: UnitData } | null {
  for (const unit of CURRICULUM) {
    for (const level of unit.levels) {
      if (level.id === levelId) {
        return { level, unit };
      }
    }
  }
  return null;
}

export function formatSignLabel(sign: SignData, language: 'id' | 'en'): string {
  if (language === 'en') {
    if (sign.wordId === sign.wordEn) return sign.wordId;
    return `${sign.wordId} (${sign.wordEn})`;
  }
  return sign.wordId;
}

function generateOptions(
  correctSign: SignData,
  pool: SignData[]
): { options: string[]; correctIndex: number } {
  const distractors = pool
    .filter(s => s.wordId !== correctSign.wordId)
    .sort(() => 0.5 - Math.random())
    .slice(0, 3);

  const combined = [correctSign, ...distractors].sort(() => 0.5 - Math.random());
  const correctIndex = combined.findIndex(s => s.wordId === correctSign.wordId);
  return {
    options: combined.map(s => s.wordId),
    correctIndex: correctIndex >= 0 ? correctIndex : 0,
  };
}

function resolveSentenceSigns(sentence: SentenceData): SignData[] {
  return sentence.signs
    .map(label => getSignByClass(label))
    .filter((s): s is SignData => Boolean(s));
}

function createSentenceSteps(
  levelId: string,
  sentence: SentenceData,
  distractorPool: string[]
): ExerciseStep[] {
  const sentenceSigns = resolveSentenceSigns(sentence);
  if (sentenceSigns.length === 0) return [];

  const primarySign = sentenceSigns[0];
  const wordBankOptions = buildWordBankOptions(sentence.signs, distractorPool);

  return [
    {
      id: `${levelId}-${sentence.id}-word-bank`,
      type: 'word-bank',
      sign: primarySign,
      sentence,
      sentenceSigns,
      wordBankOptions,
      questionId: `Susun isyarat untuk: "${sentence.meaningId}"`,
      questionEn: `Arrange the signs for: "${sentence.meaningEn}"`,
    },
    {
      id: `${levelId}-${sentence.id}-chained-camera`,
      type: 'chained-camera',
      sign: primarySign,
      sentence,
      sentenceSigns,
      questionId: `Peragakan kalimat berurutan: "${sentence.meaningId}"`,
      questionEn: `Perform the sentence in order: "${sentence.meaningEn}"`,
    },
  ];
}

export function generateExerciseSteps(level: LevelData, unit: UnitData): ExerciseStep[] {
  const unitSigns = getUnitSigns(unit.id);
  const availableWordPool = getSignsUpToUnit(unit.id).map(s => s.roboflowClass);

  if (level.isUnitReview) {
    const steps: ExerciseStep[] = [];
    const shuffledSigns = [...unitSigns].sort(() => 0.5 - Math.random()).slice(0, 3);

    shuffledSigns.forEach((sign, idx) => {
      if (idx % 2 === 0) {
        const { options, correctIndex } = generateOptions(sign, unitSigns);
        steps.push({
          id: `${level.id}-review-quiz-${sign.roboflowClass}`,
          type: 'quiz',
          sign,
          questionId: sign.scenarioId || `Isyarat manakah yang memiliki gerakan: "${sign.hintId}"?`,
          questionEn: sign.scenarioEn || `Which sign corresponds to the gesture: "${sign.hintEn}"?`,
          options,
          correctOptionIndex: correctIndex,
        });
      }
      steps.push({
        id: `${level.id}-review-camera-${sign.roboflowClass}`,
        type: 'camera',
        sign,
      });
    });

    const unitSentences = getUnitSentences(unit.id);
    const selectedSentences = [...unitSentences].sort(() => 0.5 - Math.random()).slice(0, 2);
    for (const sentence of selectedSentences) {
      steps.push(...createSentenceSteps(level.id, sentence, availableWordPool));
    }

    return steps;
  }

  const steps: ExerciseStep[] = [];
  const quizPool = unitSigns.length >= 4 ? unitSigns : LEARN_SIGNS;

  for (const sign of level.signs) {
    steps.push({
      id: `${level.id}-${sign.roboflowClass}-study`,
      type: 'study',
      sign,
    });

    const { options, correctIndex } = generateOptions(sign, quizPool);
    steps.push({
      id: `${level.id}-${sign.roboflowClass}-quiz`,
      type: 'quiz',
      sign,
      questionId: sign.scenarioId || `Isyarat manakah yang memiliki gerakan: "${sign.hintId}"?`,
      questionEn: sign.scenarioEn || `Which sign corresponds to the gesture: "${sign.hintEn}"?`,
      options,
      correctOptionIndex: correctIndex,
    });

    steps.push({
      id: `${level.id}-${sign.roboflowClass}-camera`,
      type: 'camera',
      sign,
    });
  }

  for (const sentence of level.sentences ?? []) {
    steps.push(...createSentenceSteps(level.id, sentence, availableWordPool));
  }

  return steps;
}

export function generateCharacterPracticeSteps(
  category: 'abjad' | 'angka',
  focusSignClass?: string
): ExerciseStep[] {
  const categorySigns = getCharacterSigns(category);
  const normalizedFocus = focusSignClass?.trim().toLowerCase();

  let targetSigns: SignData[];
  if (normalizedFocus) {
    const matched = categorySigns.find(
      s => s.roboflowClass.trim().toLowerCase() === normalizedFocus
    );
    targetSigns = matched
      ? [matched]
      : [...categorySigns].sort(() => 0.5 - Math.random()).slice(0, 3);
  } else {
    targetSigns = [...categorySigns].sort(() => 0.5 - Math.random()).slice(0, 3);
  }

  const steps: ExerciseStep[] = [];
  for (const sign of targetSigns) {
    steps.push({
      id: `char-${category}-${sign.roboflowClass}-study`,
      type: 'study',
      sign,
    });

    const { options, correctIndex } = generateOptions(sign, categorySigns);
    steps.push({
      id: `char-${category}-${sign.roboflowClass}-quiz`,
      type: 'quiz',
      sign,
      questionId: sign.scenarioId || `Isyarat manakah yang memiliki gerakan: "${sign.hintId}"?`,
      questionEn: sign.scenarioEn || `Which sign corresponds to the gesture: "${sign.hintEn}"?`,
      options,
      correctOptionIndex: correctIndex,
    });

    steps.push({
      id: `char-${category}-${sign.roboflowClass}-camera`,
      type: 'camera',
      sign,
    });
  }

  return steps;
}
