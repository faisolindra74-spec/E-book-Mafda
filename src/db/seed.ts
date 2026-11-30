import { count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  roles,
  users,
  profiles,
  academicYears,
  semesters,
  classes,
  teachers,
  students,
  classMembers,
  subjects,
  teacherAssignments,
  ebooks,
  ebookChapters,
  ebookContents,
  readingProgress,
  bookmarks,
  studentNotes,
  favorites,
  quizzes,
  questions,
  quizAttempts,
  answers,
  assignments,
  submissions,
  grades,
  notifications,
  announcements,
  discussions,
  achievements,
  activityLogs,
  schoolSettings,
} from './schema.ts';
import { generateTemporaryPassword, hashPassword } from '../server/security.ts';

let seedPromise: Promise<void> | null = null;

export function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeedIfEmpty().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

const INITIAL_SUBJECTS = [
  { code: 'QH', name: "Al-Qur'an Hadis", category: 'PAI & Bahasa Arab', color: '#047857' },
  { code: 'AA', name: 'Akidah Akhlak', category: 'PAI & Bahasa Arab', color: '#059669' },
  { code: 'FK', name: 'Fikih', category: 'PAI & Bahasa Arab', color: '#0D9488' },
  { code: 'SKI', name: 'Sejarah Kebudayaan Islam', category: 'PAI & Bahasa Arab', color: '#B45309' },
  { code: 'BAR', name: 'Bahasa Arab', category: 'PAI & Bahasa Arab', color: '#0F766E' },
  { code: 'PP', name: 'Pendidikan Pancasila', category: 'Umum', color: '#BE123C' },
  { code: 'BIN', name: 'Bahasa Indonesia', category: 'Umum', color: '#1D4ED8' },
  { code: 'BIG', name: 'Bahasa Inggris', category: 'Umum', color: '#2563EB' },
  { code: 'MTK', name: 'Matematika', category: 'MIPA', color: '#047857' },
  { code: 'FIS', name: 'Fisika', category: 'MIPA', color: '#0369A1' },
  { code: 'KIM', name: 'Kimia', category: 'MIPA', color: '#7C3AED' },
  { code: 'BIO', name: 'Biologi', category: 'MIPA', color: '#15803D' },
  { code: 'EKO', name: 'Ekonomi', category: 'IPS', color: '#C2410C' },
  { code: 'GEO', name: 'Geografi', category: 'IPS', color: '#0E7490' },
  { code: 'SOS', name: 'Sosiologi', category: 'IPS', color: '#9333EA' },
  { code: 'SEJ', name: 'Sejarah', category: 'IPS', color: '#A16207' },
  { code: 'INF', name: 'Informatika', category: 'MIPA', color: '#0F172A' },
  { code: 'PJOK', name: 'PJOK', category: 'Umum', color: '#DC2626' },
  { code: 'SB', name: 'Seni Budaya', category: 'Keterampilan & Mulok', color: '#DB2777' },
  { code: 'MLK', name: 'Muatan Lokal', category: 'Keterampilan & Mulok', color: '#B45309' },
];

async function runSeedIfEmpty() {
  const existingRoles = await db.select({ total: count() }).from(roles);
  if ((existingRoles[0]?.total ?? 0) > 0) {
    return;
  }

  console.log('Seeding initial database for E-Book MA Mafatihul Huda Cipari Cilacap...');

  // 1. Roles
  const insertedRoles = await db
    .insert(roles)
    .values([
      { name: 'admin', description: 'Administrator penuh sistem madrasah' },
      { name: 'guru', description: 'Pendidik / Guru pengampu mata pelajaran' },
      { name: 'siswa', description: 'Peserta didik MA Mafatihul Huda' },
    ])
    .returning();

  const roleMap = new Map(insertedRoles.map((r) => [r.name, r.id]));

  // 2. School Settings
  await db.insert(schoolSettings).values({
    schoolName: 'MA Mafatihul Huda Cipari, Cilacap',
    appName: 'E-Book MA Mafatihul Huda',
    address: 'Jl. Raya Cipari, Kec. Cipari, Kab. Cilacap, Jawa Tengah 53262',
    logoUrl: '/src/assets/images/logo_ma_mafatihul_huda_1796047955717.jpg',
    bannerUrl: '/src/assets/images/hero_madrasah_banner_1796047956150.jpg',
    primaryColor: '#047857',
    accentColor: '#C99A3E',
    maxUploadMb: 25,
    leaderboardEnabled: true,
    demoModeEnabled: true,
    aiAssistantEnabled: true,
  });

  // 3. Academic Year & Semesters
  const [ay] = await db
    .insert(academicYears)
    .values({
      name: '2025/2026',
      curriculum: 'Kurikulum Merdeka Madrasah (KMA 450)',
      isActive: true,
    })
    .returning();

  await db.insert(semesters).values([
    { academicYearId: ay.id, name: 'Ganjil', isActive: true },
    { academicYearId: ay.id, name: 'Genap', isActive: false },
  ]);

  // 4. Subjects (All 20 subjects)
  const insertedSubjects = await db
    .insert(subjects)
    .values(
      INITIAL_SUBJECTS.map((s) => ({
        ...s,
        description: `Materi pembelajaran digital ${s.name} untuk jenjang Madrasah Aliyah.`,
      }))
    )
    .returning();

  const subjectByCode = new Map(insertedSubjects.map((s) => [s.code, s.id]));

  // 5. Users & Profiles
  // Initial Super Admin uses ADMIN_INITIAL_PASSWORD from secure environment Secrets if provided,
  // otherwise starts unclaimed until activated once via POST /api/auth/setup-admin.
  const configuredAdminPass = String(process.env.ADMIN_INITIAL_PASSWORD || '').trim();
  const hasConfiguredAdminPass = configuredAdminPass.length >= 8;
  const [adminUser] = await db
    .insert(users)
    .values({
      username: 'admin',
      email: 'admin@mafatihulhuda.sch.id',
      passwordHash: hasConfiguredAdminPass ? hashPassword(configuredAdminPass) : '!UNCLAIMED!',
      roleId: roleMap.get('admin')!,
      isActive: hasConfiguredAdminPass,
      mustChangePassword: true,
    })
    .returning();

  const [guru1User, guru2User] = await db
    .insert(users)
    .values([
      {
        username: 'guru.ahmad',
        email: 'ahmad.hidayat@mafatihulhuda.sch.id',
        passwordHash: hashPassword(generateTemporaryPassword()),
        roleId: roleMap.get('guru')!,
        isActive: true,
        mustChangePassword: true,
      },
      {
        username: 'guru.siti',
        email: 'siti.rahmawati@mafatihulhuda.sch.id',
        passwordHash: hashPassword(generateTemporaryPassword()),
        roleId: roleMap.get('guru')!,
        isActive: true,
        mustChangePassword: true,
      },
    ])
    .returning();

  const [siswa1User, siswa2User, siswa3User] = await db
    .insert(users)
    .values([
      {
        username: '2025001',
        email: 'zaki.pratama@siswa.mafatihulhuda.sch.id',
        passwordHash: hashPassword(generateTemporaryPassword()),
        roleId: roleMap.get('siswa')!,
        isActive: true,
        mustChangePassword: true,
      },
      {
        username: '2025002',
        email: 'aisyah.nurul@siswa.mafatihulhuda.sch.id',
        passwordHash: hashPassword(generateTemporaryPassword()),
        roleId: roleMap.get('siswa')!,
        isActive: true,
        mustChangePassword: true,
      },
      {
        username: '2025003',
        email: 'fajar.maulana@siswa.mafatihulhuda.sch.id',
        passwordHash: hashPassword(generateTemporaryPassword()),
        roleId: roleMap.get('siswa')!,
        isActive: true,
        mustChangePassword: true,
      },
    ])
    .returning();

  await db.insert(profiles).values([
    {
      userId: adminUser.id,
      fullName: 'H. Faisol Indra, M.Pd.',
      pseudonym: 'Admin_MH',
      phone: '0812-3400-1001',
      address: 'Cipari, Cilacap',
      bio: 'Administrator Utama Platform Digital MA Mafatihul Huda Cipari.',
      xp: 0,
      level: 1,
    },
    {
      userId: guru1User.id,
      fullName: 'Ust. Ahmad Hidayat, M.Pd.I',
      pseudonym: 'UstAhmad',
      phone: '0813-2700-2001',
      address: 'Cipari, Cilacap',
      bio: 'Guru Pengampu Al-Qur’an Hadis, Fikih, dan Sejarah Kebudayaan Islam.',
      xp: 0,
      level: 1,
    },
    {
      userId: guru2User.id,
      fullName: 'Siti Rahmawati, S.Pd.',
      pseudonym: 'BuSitiMtk',
      phone: '0856-4700-2002',
      address: 'Sidareja, Cilacap',
      bio: 'Guru Matematika dan Fisika MA Mafatihul Huda Cipari.',
      xp: 0,
      level: 1,
    },
    {
      userId: siswa1User.id,
      fullName: 'Muhammad Zaki Pratama',
      pseudonym: 'Cendekia_Cipari',
      phone: '0857-1111-3001',
      address: 'Desa Cipari, Cilacap',
      bio: 'Siswa kelas X IPA 1 yang gemar mempelajari Al-Qur’an Hadis dan Matematika.',
      xp: 420,
      level: 2,
      dailyReadGoalMinutes: 25,
      todayReadMinutes: 18,
    },
    {
      userId: siswa2User.id,
      fullName: 'Aisyah Nurul Hidayah',
      pseudonym: 'Pena_AlKhawarizmi',
      phone: '0857-1111-3002',
      address: 'Desa Segaralangu, Cipari',
      bio: 'Siswa kelas X IPA 1, aktif di klub literasi dan olimpiade sains.',
      xp: 610,
      level: 3,
      dailyReadGoalMinutes: 30,
      todayReadMinutes: 28,
    },
    {
      userId: siswa3User.id,
      fullName: 'Fajar Maulana',
      pseudonym: 'Pelita_Ilmu',
      phone: '0857-1111-3003',
      address: 'Desa Caruy, Cipari',
      bio: 'Siswa kelas XI IPA 1, tertarik pada sejarah Islam dan informatika.',
      xp: 310,
      level: 2,
      dailyReadGoalMinutes: 20,
      todayReadMinutes: 12,
    },
  ]);

  // 6. Classes (X, XI, XII)
  const insertedClasses = await db
    .insert(classes)
    .values([
      { name: 'X IPA 1', gradeLevel: 'X', rombel: 'IPA 1', academicYearId: ay.id, homeroomTeacherId: guru1User.id },
      { name: 'X IPS 1', gradeLevel: 'X', rombel: 'IPS 1', academicYearId: ay.id, homeroomTeacherId: guru2User.id },
      { name: 'XI IPA 1', gradeLevel: 'XI', rombel: 'IPA 1', academicYearId: ay.id, homeroomTeacherId: guru2User.id },
      { name: 'XI Keagamaan', gradeLevel: 'XI', rombel: 'Keagamaan', academicYearId: ay.id, homeroomTeacherId: guru1User.id },
      { name: 'XII IPA 1', gradeLevel: 'XII', rombel: 'IPA 1', academicYearId: ay.id, homeroomTeacherId: guru2User.id },
      { name: 'XII IPS 1', gradeLevel: 'XII', rombel: 'IPS 1', academicYearId: ay.id, homeroomTeacherId: guru1User.id },
    ])
    .returning();

  const classXIPA1 = insertedClasses[0];
  const classXIIPA1 = insertedClasses[2];

  // 7. Teachers & Students
  const [teacher1, teacher2] = await db
    .insert(teachers)
    .values([
      { userId: guru1User.id, nip: '198604122015031002', specialization: 'Pendidikan Agama Islam', status: 'Aktif' },
      { userId: guru2User.id, nip: '199108202019032008', specialization: 'Pendidikan Matematika', status: 'Aktif' },
    ])
    .returning();

  const [student1, student2, student3] = await db
    .insert(students)
    .values([
      { userId: siswa1User.id, nis: '2025001', nisn: '0081234561', classId: classXIPA1.id, enrollmentYear: 2025, status: 'Aktif' },
      { userId: siswa2User.id, nis: '2025002', nisn: '0081234562', classId: classXIPA1.id, enrollmentYear: 2025, status: 'Aktif' },
      { userId: siswa3User.id, nis: '2025003', nisn: '0081234563', classId: classXIIPA1.id, enrollmentYear: 2024, status: 'Aktif' },
    ])
    .returning();

  await db.insert(classMembers).values([
    { classId: classXIPA1.id, studentId: student1.id, academicYearId: ay.id },
    { classId: classXIPA1.id, studentId: student2.id, academicYearId: ay.id },
    { classId: classXIIPA1.id, studentId: student3.id, academicYearId: ay.id },
  ]);

  await db.insert(teacherAssignments).values([
    { teacherId: teacher1.id, subjectId: subjectByCode.get('QH')!, classId: classXIPA1.id, academicYearId: ay.id },
    { teacherId: teacher1.id, subjectId: subjectByCode.get('FK')!, classId: classXIPA1.id, academicYearId: ay.id },
    { teacherId: teacher1.id, subjectId: subjectByCode.get('SKI')!, classId: classXIIPA1.id, academicYearId: ay.id },
    { teacherId: teacher2.id, subjectId: subjectByCode.get('MTK')!, classId: classXIPA1.id, academicYearId: ay.id },
    { teacherId: teacher2.id, subjectId: subjectByCode.get('FIS')!, classId: classXIIPA1.id, academicYearId: ay.id },
  ]);

  // 8. E-Books (4 Published + 1 Pending Approval)
  const [ebQuran, ebFikih, ebMtk, ebSki, ebPending] = await db
    .insert(ebooks)
    .values([
      {
        title: "Al-Qur'an Hadis Kelas X: Keautentikan Wahyu & Ilmu Hadis",
        slug: 'alquran-hadis-kelas-x-wahyu',
        description:
          'Modul interaktif kelas X yang membahas sejarah turunnya Al-Qur’an, kemukjizatan, serta klasifikasi Hadis Shahih, Hasan, dan Dhaif lengkap dengan ayat Arab RTL dan latihan interaktif.',
        authorName: 'Ust. Ahmad Hidayat, M.Pd.I',
        authorId: guru1User.id,
        subjectId: subjectByCode.get('QH')!,
        gradeLevel: 'X',
        semesterName: 'Ganjil',
        category: 'Buku Teks Utama',
        format: 'interactive',
        coverUrl: '/src/assets/images/cover_alquran_hadis_1796047957623.jpg',
        status: 'published',
        allowDownload: true,
        accessScope: 'all',
        readCount: 148,
      },
      {
        title: 'Fikih Ibadah & Muamalah Kontemporer Kelas X',
        slug: 'fikih-ibadah-muamalah-x',
        description:
          'Panduan komprehensif Fikih Madrasah Aliyah mencakup konsep fikih, thaharah, pengurusan jenazah, zakat produktif, hingga akad ekonomi syariah modern.',
        authorName: 'Ust. Ahmad Hidayat, M.Pd.I',
        authorId: guru1User.id,
        subjectId: subjectByCode.get('FK')!,
        gradeLevel: 'X',
        semesterName: 'Ganjil',
        category: 'Buku Teks Utama',
        format: 'interactive',
        coverUrl: '/src/assets/images/cover_fikih_ibadah_1796047958545.jpg',
        status: 'published',
        allowDownload: true,
        accessScope: 'all',
        readCount: 112,
      },
      {
        title: 'Matematika Fase E: Eksponen, Logaritma & Barisan Geometri',
        slug: 'matematika-fase-e-eksponen',
        description:
          'E-Book interaktif Matematika kelas X dilengkapi rumus LaTeX presisi, simulasi pertumbuhan eksponensial, dan contoh penerapan pada perhitungan zakat serta sains.',
        authorName: 'Siti Rahmawati, S.Pd.',
        authorId: guru2User.id,
        subjectId: subjectByCode.get('MTK')!,
        gradeLevel: 'X',
        semesterName: 'Ganjil',
        category: 'Modul Interaktif',
        format: 'interactive',
        coverUrl: '/src/assets/images/cover_matematika_sains_1796047958722.jpg',
        status: 'published',
        allowDownload: true,
        accessScope: 'all',
        readCount: 164,
      },
      {
        title: 'Sejarah Kebudayaan Islam: Peradaban Emas & Dakwah Nusantara',
        slug: 'ski-peradaban-emas-nusantara',
        description:
          'Menelusuri kejayaan keilmuan Baitul Hikmah hingga masuknya Islam secara damai di Nusantara melalui jalur perdagangan, pendidikan pesantren, dan budaya.',
        authorName: 'Ust. Ahmad Hidayat, M.Pd.I',
        authorId: guru1User.id,
        subjectId: subjectByCode.get('SKI')!,
        gradeLevel: 'XI',
        semesterName: 'Ganjil',
        category: 'Referensi Pengayaan',
        format: 'interactive',
        coverUrl: '/src/assets/images/cover_sejarah_islam_1796047959734.jpg',
        status: 'published',
        allowDownload: false,
        accessScope: 'all',
        readCount: 89,
      },
      {
        title: 'Fisika Kelas XI: Dinamika Gerak & Hukum Newton (Pengajuan)',
        slug: 'fisika-xi-dinamika-newton',
        description:
          'Draf modul interaktif Fisika untuk kelas XI IPA yang diajukan oleh guru untuk ditinjau dan disetujui oleh Admin Madrasah.',
        authorName: 'Siti Rahmawati, S.Pd.',
        authorId: guru2User.id,
        subjectId: subjectByCode.get('FIS')!,
        gradeLevel: 'XI',
        semesterName: 'Genap',
        category: 'Modul Interaktif',
        format: 'interactive',
        coverUrl: '/src/assets/images/cover_matematika_sains_1796047958722.jpg',
        status: 'pending',
        allowDownload: true,
        accessScope: 'all',
        readCount: 4,
      },
    ])
    .returning();

  // Chapters & Rich Interactive Blocks for Al-Qur'an Hadis
  const [qhCh1, qhCh2] = await db
    .insert(ebookChapters)
    .values([
      {
        ebookId: ebQuran.id,
        title: "Bab 1: Pengertian dan Kemukjizatan Al-Qur'an",
        orderIndex: 0,
        summary: "Memahami definisi Al-Qur'an menurut ulama, nama-nama lain Al-Qur'an, dan bukti kemukjizatannya.",
      },
      {
        ebookId: ebQuran.id,
        title: 'Bab 2: Kedudukan dan Klasifikasi Hadis',
        orderIndex: 1,
        summary: 'Mempelajari unsur sanad, matan, rawi, serta pembagian Hadis Shahih, Hasan, dan Dhaif.',
      },
    ])
    .returning();

  await db.insert(ebookContents).values([
    {
      chapterId: qhCh1.id,
      blockType: 'objectives',
      orderIndex: 0,
      contentJson: {
        title: 'Tujuan Pembelajaran Bab 1',
        items: [
          "Menjelaskan definisi Al-Qur'an secara etimologis dan terminologis.",
          "Mengidentifikasi bukti autentisitas dan penjagaan Al-Qur'an sepanjang zaman.",
          "Menunjukkan sikap cinta Al-Qur'an dalam kehidupan sehari-hari di madrasah.",
        ],
      },
    },
    {
      chapterId: qhCh1.id,
      blockType: 'heading',
      orderIndex: 1,
      contentJson: { text: "Jaminan Penjagaan Al-Qur'an oleh Allah SWT" },
    },
    {
      chapterId: qhCh1.id,
      blockType: 'paragraph',
      orderIndex: 2,
      contentJson: {
        text: "Al-Qur'an adalah kalamullah yang diturunkan kepada Nabi Muhammad SAW melalui Malaikat Jibril secara berangsur-angsur (mutawatir), dimulai dari Surah Al-Fatihah dan diakhiri Surah An-Nas, serta membacanya bernilai ibadah. Keasliannya dijamin langsung oleh Allah SWT hingga hari kiamat.",
      },
    },
    {
      chapterId: qhCh1.id,
      blockType: 'arabic',
      orderIndex: 3,
      contentJson: {
        arabic: 'إِنَّا نَحْنُ نَزَّلْنَا الذِّكْرَ وَإِنَّا لَهُ لَحَافِظُونَ',
        transliteration: 'Innā naḥnu nazzalnaż-żikra wa innā lahū laḥāfiẓūn.',
        translation:
          'Sesungguhnya Kamilah yang menurunkan Al-Qur’an, dan pasti Kami (pula) yang memeliharanya. (QS. Al-Hijr: 9)',
        reference: 'QS. Al-Hijr [15]: 9',
      },
    },
    {
      chapterId: qhCh1.id,
      blockType: 'flashcard',
      orderIndex: 4,
      contentJson: {
        front: 'Apa arti Al-Furqan sebagai salah satu nama Al-Qur’an?',
        back: 'Al-Furqan berarti pembeda, yakni kitab yang membedakan antara yang hak (benar) dan yang batil (salah).',
      },
    },
    {
      chapterId: qhCh1.id,
      blockType: 'accordion',
      orderIndex: 5,
      contentJson: {
        title: 'Aspek-Aspek Kemukjizatan (I’jaz) Al-Qur’an',
        items: [
          {
            heading: '1. Aspek Kebahasaan (Balaghah)',
            body: 'Susunan kata, ritme, dan kedalaman makna Al-Qur’an tidak pernah mampu ditandingi oleh para sastrawan Arab terbaik sekalipun.',
          },
          {
            heading: '2. Aspek Pemberitaan Gaib & Sejarah',
            body: 'Mengisahkan peristiwa umat terdahulu serta kabar masa depan yang terbukti kebenarannya.',
          },
          {
            heading: '3. Aspek Isyarat Ilmiah (I’jaz Ilmi)',
            body: 'Memuat isyarat fenomena alam seperti proses penciptaan manusia dan peredaran benda langit yang selaras dengan sains modern.',
          },
        ],
      },
    },
    {
      chapterId: qhCh1.id,
      blockType: 'glossary',
      orderIndex: 6,
      contentJson: {
        items: [
          { term: 'Mutawatir', definition: 'Diriwayatkan oleh banyak orang pada setiap generasi sehingga mustahil bersepakat dusta.' },
          { term: 'Nuzulul Qur’an', definition: 'Peristiwa turunnya wahyu Al-Qur’an pertama kali kepada Nabi Muhammad SAW di Gua Hira.' },
          { term: 'I’jaz', definition: 'Ketidakmampuan makhluk untuk menandingi mukjizat yang diberikan kepada para nabi.' },
        ],
      },
    },
    {
      chapterId: qhCh1.id,
      blockType: 'practice',
      orderIndex: 7,
      contentJson: {
        question: 'Surah apakah yang memuat jaminan langsung dari Allah SWT tentang penjagaan keaslian Al-Qur’an?',
        options: ['QS. Al-Baqarah: 2', 'QS. Al-Hijr: 9', 'QS. Al-Alaq: 1-5', 'QS. Al-Maidah: 3'],
        answer: 'QS. Al-Hijr: 9',
        explanation: 'QS. Al-Hijr ayat 9 secara tegas menyatakan bahwa Allah menurunkan Adz-Dzikr (Al-Qur’an) dan menjamin pemeliharaannya.',
      },
    },
    {
      chapterId: qhCh1.id,
      blockType: 'summary',
      orderIndex: 8,
      contentJson: {
        title: 'Rangkuman Bab 1',
        text: "Al-Qur'an merupakan mukjizat terbesar Nabi Muhammad SAW yang terjaga keotentikannya melalui hafalan para huffaz dan kodifikasi mushaf secara mutawatir sejak zaman sahabat.",
      },
    },
    {
      chapterId: qhCh2.id,
      blockType: 'heading',
      orderIndex: 0,
      contentJson: { text: 'Unsur-Unsur Pembentuk Hadis: Sanad, Matan, dan Rawi' },
    },
    {
      chapterId: qhCh2.id,
      blockType: 'concept_map',
      orderIndex: 1,
      contentJson: {
        center: 'Struktur Hadis',
        branches: [
          { label: 'Sanad', detail: 'Rantai perawi yang menyambungkan hadis hingga Rasulullah SAW' },
          { label: 'Matan', detail: 'Redaksi isi atau materi sabda/perbuatan Nabi SAW' },
          { label: 'Rawi', detail: 'Orang yang meriwayatkan dan menuliskan hadis dalam kitab' },
        ],
      },
    },
    {
      chapterId: qhCh2.id,
      blockType: 'table',
      orderIndex: 2,
      contentJson: {
        headers: ['Klasifikasi Hadis', 'Kualitas Sanad', 'Kedudukan Hukum'],
        rows: [
          ['Hadis Shahih', 'Bersambung, perawi adil & dhabit sempurna', 'Wajib diamalkan sebagai hujjah'],
          ['Hadis Hasan', 'Bersambung, perawi adil & hafalan cukup baik', 'Dapat dijadikan hujjah hukum'],
          ['Hadis Dhaif', 'Terputus atau ada kelemahan pada perawi', 'Tidak untuk penetapan hukum wajib/haram'],
        ],
      },
    },
  ]);

  // Chapters & Blocks for Matematika (LaTeX + Interactive Simulation)
  const [mtkCh1] = await db
    .insert(ebookChapters)
    .values([
      {
        ebookId: ebMtk.id,
        title: 'Bab 1: Sifat Eksponen & Simulasi Pertumbuhan',
        orderIndex: 0,
        summary: 'Memahami aturan bilangan berpangkat dan memodelkan pertumbuhan eksponensial.',
      },
    ])
    .returning();

  await db.insert(ebookContents).values([
    {
      chapterId: mtkCh1.id,
      blockType: 'heading',
      orderIndex: 0,
      contentJson: { text: 'Konsep Bilangan Berpangkat (Eksponen)' },
    },
    {
      chapterId: mtkCh1.id,
      blockType: 'paragraph',
      orderIndex: 1,
      contentJson: {
        text: 'Jika a adalah bilangan real dan n adalah bilangan bulat positif, maka perkalian berulang a sebanyak n faktor ditulis sebagai a pangkat n. Berikut rumus sifat dasar eksponen:',
      },
    },
    {
      chapterId: mtkCh1.id,
      blockType: 'latex',
      orderIndex: 2,
      contentJson: {
        formula: 'a^m \\times a^n = a^{m+n}, \\quad \\frac{a^m}{a^n} = a^{m-n}, \\quad (a^m)^n = a^{m \\cdot n}',
        caption: 'Tiga sifat fundamental operasi eksponen untuk a ≠ 0',
      },
    },
    {
      chapterId: mtkCh1.id,
      blockType: 'simulation',
      orderIndex: 3,
      contentJson: {
        simType: 'exponential_growth',
        title: 'Simulasi Pertumbuhan Eksponensial: f(t) = N₀ · rᵗ',
        description:
          'Geser parameter nilai awal (N₀) dan rasio pertumbuhan (r) untuk melihat bagaimana jumlah populasi atau tabungan syariah berkembang secara eksponensial terhadap waktu (t).',
        initialValue: 10,
        growthRate: 1.5,
      },
    },
    {
      chapterId: mtkCh1.id,
      blockType: 'practice',
      orderIndex: 4,
      contentJson: {
        question: 'Sederhanakan bentuk (2³ × 2⁴) / 2⁵ adalah...',
        options: ['2', '4', '8', '16'],
        answer: '4',
        explanation: '2^(3+4-5) = 2² = 4.',
      },
    },
  ]);

  // Chapters for Fikih & SKI
  const [fkCh1] = await db
    .insert(ebookChapters)
    .values([
      {
        ebookId: ebFikih.id,
        title: 'Bab 1: Konsep Fikih & Zakat Produktif',
        orderIndex: 0,
        summary: 'Memahami maqashid syariah dan perhitungan zakat mal kontemporer.',
      },
    ])
    .returning();

  await db.insert(ebookContents).values([
    {
      chapterId: fkCh1.id,
      blockType: 'heading',
      orderIndex: 0,
      contentJson: { text: 'Prinsip Keadilan Sosial dalam Zakat' },
    },
    {
      chapterId: fkCh1.id,
      blockType: 'arabic',
      orderIndex: 1,
      contentJson: {
        arabic: 'خُذْ مِنْ أَمْوَالِهِمْ صَدَقَةً تُطَهِّرُهُمْ وَتُزَكِّيهِمْ بِهَا',
        transliteration: 'Khuż min amwālihim ṣadaqatan tuṭahhiruhum wa tuzakkīhim bihā.',
        translation:
          'Ambillah zakat dari harta mereka, guna membersihkan dan menyucikan mereka. (QS. At-Taubah: 103)',
        reference: 'QS. At-Taubah [9]: 103',
      },
    },
    {
      chapterId: fkCh1.id,
      blockType: 'latex',
      orderIndex: 2,
      contentJson: {
        formula: '\\text{Zakat Mal} = 2.5\\% \\times \\text{Total Harta Bersih (mencapai Nishab 85g Emas)}',
        caption: 'Rumus perhitungan Zakat Mal tahunan (Haul 1 tahun Hijriah)',
      },
    },
  ]);

  const [skiCh1] = await db
    .insert(ebookChapters)
    .values([
      {
        ebookId: ebSki.id,
        title: 'Bab 1: Kejayaan Baitul Hikmah & Ilmuwan Muslim',
        orderIndex: 0,
        summary: 'Kontribusi Al-Khawarizmi, Ibnu Sina, dan Ibnu Al-Haytham terhadap peradaban dunia.',
      },
    ])
    .returning();

  await db.insert(ebookContents).values([
    {
      chapterId: skiCh1.id,
      blockType: 'heading',
      orderIndex: 0,
      contentJson: { text: 'Baitul Hikmah Baghdad sebagai Pusat Riset Dunia' },
    },
    {
      chapterId: skiCh1.id,
      blockType: 'paragraph',
      orderIndex: 1,
      contentJson: {
        text: 'Pada masa Dinasti Abbasiyah, khususnya era Khalifah Al-Ma’mun, Baitul Hikmah berkembang menjadi perpustakaan, akademi penerjemahan, dan pusat penelitian ilmiah yang melahirkan dasar aljabar, optika modern, serta kedokteran klinis.',
      },
    },
  ]);

  // Pending ebook chapter
  const [fisCh1] = await db
    .insert(ebookChapters)
    .values([
      {
        ebookId: ebPending.id,
        title: 'Bab 1: Hukum I, II, dan III Newton',
        orderIndex: 0,
        summary: 'Konsep inersia, percepatan benda, dan pasangan gaya aksi-reaksi.',
      },
    ])
    .returning();

  await db.insert(ebookContents).values([
    {
      chapterId: fisCh1.id,
      blockType: 'latex',
      orderIndex: 0,
      contentJson: {
        formula: '\\sum \\vec{F} = m \\cdot \\vec{a}',
        caption: 'Persamaan Hukum II Newton tentang gerak benda',
      },
    },
  ]);

  // 9. Reading Progress, Bookmarks, Notes, Favorites
  await db.insert(readingProgress).values([
    { userId: siswa1User.id, ebookId: ebQuran.id, lastChapterId: qhCh1.id, lastPage: 2, percentComplete: 68, durationSeconds: 1620 },
    { userId: siswa1User.id, ebookId: ebMtk.id, lastChapterId: mtkCh1.id, lastPage: 1, percentComplete: 45, durationSeconds: 980 },
    { userId: siswa2User.id, ebookId: ebQuran.id, lastChapterId: qhCh2.id, lastPage: 2, percentComplete: 100, durationSeconds: 2450 },
    { userId: siswa2User.id, ebookId: ebFikih.id, lastChapterId: fkCh1.id, lastPage: 1, percentComplete: 80, durationSeconds: 1300 },
    { userId: siswa3User.id, ebookId: ebSki.id, lastChapterId: skiCh1.id, lastPage: 1, percentComplete: 55, durationSeconds: 840 },
  ]);

  await db.insert(favorites).values([
    { userId: siswa1User.id, ebookId: ebQuran.id },
    { userId: siswa1User.id, ebookId: ebMtk.id },
    { userId: siswa2User.id, ebookId: ebQuran.id },
  ]);

  await db.insert(bookmarks).values([
    { userId: siswa1User.id, ebookId: ebQuran.id, chapterId: qhCh1.id, pageNumber: 1, label: 'Dalil QS. Al-Hijr ayat 9' },
  ]);

  await db.insert(studentNotes).values([
    {
      userId: siswa1User.id,
      ebookId: ebQuran.id,
      chapterId: qhCh1.id,
      highlightedText: 'Mutawatir: Diriwayatkan oleh banyak orang pada setiap generasi',
      noteText: 'Perlu dihafalkan untuk ulangan harian Al-Qur’an Hadis pekan depan.',
      color: 'emerald',
    },
  ]);

  // 10. Quizzes & Questions (covering all 8 question types!)
  const [quizQH, quizMtk, quizRemedial] = await db
    .insert(quizzes)
    .values([
      {
        title: "Evaluasi Bab 1: Autentisitas Al-Qur'an & Ilmu Hadis",
        description: 'Uji pemahaman berbagai tipe soal (PG, PG Kompleks, Benar/Salah, Isian, Menjodohkan, Drag & Drop, Esai).',
        subjectId: subjectByCode.get('QH')!,
        classId: classXIPA1.id,
        gradeLevel: 'X',
        ebookId: ebQuran.id,
        teacherId: guru1User.id,
        timeLimitMinutes: 25,
        kkm: 75,
        shuffleQuestions: false,
        shuffleOptions: false,
        showExplanation: true,
        isRemedial: false,
        isEnrichment: false,
        status: 'published',
        dueAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
      {
        title: 'Kuis Interaktif Eksponen & Logaritma',
        description: 'Latihan penerapan sifat eksponen dan pemodelan matematika Fase E.',
        subjectId: subjectByCode.get('MTK')!,
        classId: classXIPA1.id,
        gradeLevel: 'X',
        ebookId: ebMtk.id,
        teacherId: guru2User.id,
        timeLimitMinutes: 20,
        kkm: 75,
        shuffleQuestions: true,
        shuffleOptions: true,
        showExplanation: true,
        status: 'published',
        dueAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      },
      {
        title: 'Remedial Fikih Zakat & Thaharah',
        description: 'Kuis perbaikan nilai bagi siswa yang belum melampaui KKTP 75 pada materi Fikih Bab 1.',
        subjectId: subjectByCode.get('FK')!,
        classId: classXIPA1.id,
        gradeLevel: 'X',
        ebookId: ebFikih.id,
        teacherId: guru1User.id,
        timeLimitMinutes: 15,
        kkm: 75,
        isRemedial: true,
        status: 'published',
      },
    ])
    .returning();

  await db.insert(questions).values([
    {
      quizId: quizQH.id,
      subjectId: subjectByCode.get('QH')!,
      teacherId: guru1User.id,
      questionType: 'pg',
      prompt: "Surah dan ayat yang menegaskan jaminan Allah SWT dalam menjaga keaslian Al-Qur'an adalah...",
      optionsJson: ['QS. Al-Hijr: 9', 'QS. Al-Baqarah: 183', 'QS. Ali Imran: 104', 'QS. Al-Maidah: 3'],
      correctAnswerJson: 'QS. Al-Hijr: 9',
      explanation: 'QS. Al-Hijr ayat 9 menegaskan bahwa Allah menurunkan Adz-Dzikr dan menjamin penjagaannya.',
      points: 15,
      difficulty: 'Mudah',
      orderIndex: 0,
    },
    {
      quizId: quizQH.id,
      subjectId: subjectByCode.get('QH')!,
      teacherId: guru1User.id,
      questionType: 'pg_kompleks',
      prompt: 'Pilih DUA syarat utama agar suatu hadis dikategorikan sebagai Hadis Shahih:',
      optionsJson: [
        'Sanadnya bersambung hingga Rasulullah SAW',
        'Perawinya bersifat adil dan dhabit',
        'Diriwayatkan hanya oleh satu generasi akhir',
        'Memiliki illat (cacat tersembunyi)',
      ],
      correctAnswerJson: ['Sanadnya bersambung hingga Rasulullah SAW', 'Perawinya bersifat adil dan dhabit'],
      explanation: 'Syarat hadis shahih meliputi sanad bersambung, perawi adil, dhabit, tidak syadz, dan tidak berillat.',
      points: 15,
      difficulty: 'Sedang',
      orderIndex: 1,
    },
    {
      quizId: quizQH.id,
      subjectId: subjectByCode.get('QH')!,
      teacherId: guru1User.id,
      questionType: 'benar_salah',
      prompt: 'Matan adalah rangkaian nama-nama perawi yang menyampaikan hadis secara berurutan.',
      optionsJson: ['Benar', 'Salah'],
      correctAnswerJson: 'Salah',
      explanation: 'Salah. Rangkaian perawi disebut Sanad, sedangkan isi redaksi hadis disebut Matan.',
      points: 10,
      difficulty: 'Mudah',
      orderIndex: 2,
    },
    {
      quizId: quizQH.id,
      subjectId: subjectByCode.get('QH')!,
      teacherId: guru1User.id,
      questionType: 'isian',
      prompt: "Nama lain Al-Qur'an yang berarti 'Pembeda antara yang hak dan batil' adalah Al-...",
      optionsJson: [],
      correctAnswerJson: ['Furqan', 'Al-Furqan'],
      explanation: "Al-Furqan adalah nama lain Al-Qur'an yang berarti pembeda antara kebenaran dan kebatilan.",
      points: 10,
      difficulty: 'Mudah',
      orderIndex: 3,
    },
    {
      quizId: quizQH.id,
      subjectId: subjectByCode.get('QH')!,
      teacherId: guru1User.id,
      questionType: 'menjodohkan',
      prompt: 'Jodohkan istilah Ilmu Hadis berikut dengan pengertiannya yang tepat:',
      optionsJson: {
        left: ['Sanad', 'Matan', 'Rawi'],
        right: ['Rantai perawi hadis', 'Isi redaksi sabda Nabi', 'Orang yang meriwayatkan hadis'],
      },
      correctAnswerJson: {
        Sanad: 'Rantai perawi hadis',
        Matan: 'Isi redaksi sabda Nabi',
        Rawi: 'Orang yang meriwayatkan hadis',
      },
      explanation: 'Sanad adalah rantai perawi, Matan adalah redaksi isi hadis, dan Rawi adalah periwayatnya.',
      points: 15,
      difficulty: 'Sedang',
      orderIndex: 4,
    },
    {
      quizId: quizQH.id,
      subjectId: subjectByCode.get('QH')!,
      teacherId: guru1User.id,
      questionType: 'drag_drop',
      prompt: 'Urutkan tingkatan kualitas hadis berikut dari yang paling kuat hingga paling lemah:',
      optionsJson: ['Hadis Dhaif', 'Hadis Shahih', 'Hadis Hasan'],
      correctAnswerJson: ['Hadis Shahih', 'Hadis Hasan', 'Hadis Dhaif'],
      explanation: 'Urutan kekuatan hadis berdasarkan kualitas sanad: Shahih > Hasan > Dhaif.',
      points: 15,
      difficulty: 'Sedang',
      orderIndex: 5,
    },
    {
      quizId: quizQH.id,
      subjectId: subjectByCode.get('QH')!,
      teacherId: guru1User.id,
      questionType: 'melengkapi',
      prompt: 'Lengkapi kalimat: Wahyu pertama diturunkan kepada Nabi Muhammad SAW di Gua [1] melalui Malaikat [2].',
      optionsJson: ['Gua Hira / Jibril'],
      correctAnswerJson: ['Hira', 'Jibril'],
      explanation: 'Wahyu pertama (QS. Al-Alaq 1-5) turun di Gua Hira melalui Malaikat Jibril AS.',
      points: 10,
      difficulty: 'Mudah',
      orderIndex: 6,
    },
    {
      quizId: quizQH.id,
      subjectId: subjectByCode.get('QH')!,
      teacherId: guru1User.id,
      questionType: 'esai',
      prompt: "Jelaskan secara singkat bagaimana cara pelajar MA Mafatihul Huda mengamalkan kecintaan terhadap Al-Qur'an di era digital!",
      optionsJson: [],
      correctAnswerJson: 'Penilaian manual guru berdasarkan kedalaman refleksi dan contoh nyata.',
      explanation: 'Jawaban dinilai oleh guru berdasarkan ketepatan konsep, contoh konkret, dan sikap akhlakul karimah.',
      points: 10,
      difficulty: 'Sulit',
      orderIndex: 7,
    },
    // Quiz Matematika questions
    {
      quizId: quizMtk.id,
      subjectId: subjectByCode.get('MTK')!,
      teacherId: guru2User.id,
      questionType: 'pg',
      prompt: 'Hasil dari 3² × 3³ adalah...',
      optionsJson: ['27', '81', '243', '729'],
      correctAnswerJson: '243',
      explanation: '3² × 3³ = 3^(2+3) = 3⁵ = 243.',
      points: 50,
      difficulty: 'Mudah',
      orderIndex: 0,
    },
    {
      quizId: quizMtk.id,
      subjectId: subjectByCode.get('MTK')!,
      teacherId: guru2User.id,
      questionType: 'isian',
      prompt: 'Jika 2ˣ = 32, maka nilai x adalah...',
      optionsJson: [],
      correctAnswerJson: ['5'],
      explanation: 'Karena 2⁵ = 32, maka x = 5.',
      points: 50,
      difficulty: 'Mudah',
      orderIndex: 1,
    },
    // Quiz Remedial Fikih
    {
      quizId: quizRemedial.id,
      subjectId: subjectByCode.get('FK')!,
      teacherId: guru1User.id,
      questionType: 'pg',
      prompt: 'Berapakah kadar zakat mal yang wajib dikeluarkan ketika harta telah mencapai nishab dan haul?',
      optionsJson: ['1%', '2,5%', '5%', '10%'],
      correctAnswerJson: '2,5%',
      explanation: 'Kadar zakat mal (emas, perak, tabungan, perdagangan) adalah 2,5% atau 1/40.',
      points: 100,
      difficulty: 'Mudah',
      orderIndex: 0,
    },
  ]);

  // Sample completed quiz attempt & grades for analytics
  const [attempt1] = await db
    .insert(quizAttempts)
    .values({
      quizId: quizMtk.id,
      studentId: siswa1User.id,
      submittedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      autoScore: 100,
      manualScore: 0,
      totalScore: 100,
      maxScore: 100,
      status: 'graded',
      isPassed: true,
    })
    .returning();

  await db.insert(grades).values([
    {
      studentId: siswa1User.id,
      subjectId: subjectByCode.get('MTK')!,
      sourceType: 'quiz',
      sourceId: attempt1.id,
      title: 'Kuis Interaktif Eksponen & Logaritma',
      score: 92,
      kkm: 75,
      notes: 'Sangat baik, pertahankan ketelitian perhitungan!',
      gradedBy: guru2User.id,
    },
    {
      studentId: siswa2User.id,
      subjectId: subjectByCode.get('QH')!,
      sourceType: 'quiz',
      title: "Evaluasi Bab 1: Autentisitas Al-Qur'an",
      score: 95,
      kkm: 75,
      notes: 'Pemahaman dalil dan ilmu hadis sangat mendalam.',
      gradedBy: guru1User.id,
    },
    {
      studentId: siswa1User.id,
      subjectId: subjectByCode.get('FK')!,
      sourceType: 'assignment',
      title: 'Studi Kasus Perhitungan Zakat Mal',
      score: 86,
      kkm: 75,
      notes: 'Langkah perhitungan tepat dan rapi.',
      gradedBy: guru1User.id,
    },
  ]);

  // 11. Assignments & Submissions
  const [asg1, asg2] = await db
    .insert(assignments)
    .values([
      {
        title: 'Resume Kemukjizatan Al-Qur’an di Era Sains Modern',
        description:
          'Buat ringkasan 1 halaman (boleh ketik langsung atau unggah foto catatan/PDF) mengenai satu contoh isyarat ilmiah dalam Al-Qur’an beserta referensinya.',
        subjectId: subjectByCode.get('QH')!,
        classId: classXIPA1.id,
        gradeLevel: 'X',
        teacherId: guru1User.id,
        dueAt: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
        maxScore: 100,
        status: 'published',
      },
      {
        title: 'Proyek Pemodelan Pertumbuhan Tabungan Syariah',
        description:
          'Hitung perkembangan dana tabungan pendidikan selama 5 tahun menggunakan rumus barisan geometri dan unggah lembar kerja Anda.',
        subjectId: subjectByCode.get('MTK')!,
        classId: classXIPA1.id,
        gradeLevel: 'X',
        teacherId: guru2User.id,
        dueAt: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000),
        maxScore: 100,
        status: 'published',
      },
    ])
    .returning();

  await db.insert(submissions).values([
    {
      assignmentId: asg1.id,
      studentId: siswa2User.id,
      contentText:
        'Salah satu contoh isyarat ilmiah dalam Al-Qur’an terdapat pada QS. Al-Anbiya ayat 30 tentang asal mula kehidupan dari air serta pemisahan langit dan bumi.',
      status: 'submitted',
    },
  ]);

  // 12. Announcements
  await db.insert(announcements).values([
    {
      title: 'Peluncuran Platform E-Book Digital MA Mafatihul Huda Cipari',
      content:
        'Assalamu’alaikum Wr. Wb. Selamat datang di platform E-Book MA Mafatihul Huda Cipari Cilacap Semester Ganjil 2025/2026. Seluruh siswa diharapkan mengaktifkan target membaca harian minimal 20 menit dan menyelesaikan evaluasi bab tepat waktu.',
      targetRole: 'all',
      authorId: adminUser.id,
      isPinned: true,
    },
    {
      title: 'Jadwal Penilaian Tengah Semester (PTS) Berbasis Digital',
      content:
        'PTS Semester Ganjil dilaksanakan mulai pekan depan. Pastikan seluruh e-book wajib sudah dibaca hingga 100% dan catatan penting sudah dirangkum.',
      targetRole: 'siswa',
      classId: classXIPA1.id,
      authorId: guru1User.id,
      isPinned: false,
    },
  ]);

  // 13. Discussions
  const [disc1] = await db
    .insert(discussions)
    .values({
      subjectId: subjectByCode.get('QH')!,
      classId: classXIPA1.id,
      ebookId: ebQuran.id,
      authorId: siswa1User.id,
      title: 'Perbedaan Hadis Shahih Lidzatihi dan Lighairihi',
      content:
        'Assalamu’alaikum Ustadz, izin bertanya apa perbedaan mendasar antara Hadis Shahih Lidzatihi dan Shahih Lighairihi dalam Bab 2?',
    })
    .returning();

  await db.insert(discussions).values({
    subjectId: subjectByCode.get('QH')!,
    classId: classXIPA1.id,
    ebookId: ebQuran.id,
    parentId: disc1.id,
    authorId: guru1User.id,
    title: '',
    content:
      'Wa’alaikumussalam Zaki, pertanyaan bagus! Shahih Lidzatihi sudah memenuhi seluruh syarat shahih dengan sendirinya, sedangkan Shahih Lighairihi awalnya berderajat Hasan Lidzatihi lalu naik derajatnya karena dikuatkan oleh jalur sanad lain yang semakna.',
  });

  // 14. Achievements
  await db.insert(achievements).values([
    {
      userId: siswa1User.id,
      code: 'first_reader',
      title: 'Pembaca Perdana',
      description: 'Menyelesaikan sesi membaca e-book pertama di perpustakaan digital.',
      icon: 'book',
      xpReward: 50,
    },
    {
      userId: siswa1User.id,
      code: 'quiz_master',
      title: 'Bintang Evaluasi',
      description: 'Meraih nilai di atas 90 pada kuis interaktif.',
      icon: 'trophy',
      xpReward: 100,
    },
    {
      userId: siswa2User.id,
      code: 'chapter_finisher',
      title: 'Khatam Modul Bab',
      description: 'Menuntaskan 100% progres membaca pada modul Al-Qur’an Hadis.',
      icon: 'award',
      xpReward: 150,
    },
  ]);

  // 15. Notifications
  await db.insert(notifications).values([
    {
      userId: siswa1User.id,
      type: 'ebook',
      title: 'E-Book Baru Tersedia',
      message: "Modul Al-Qur'an Hadis Kelas X telah dipublikasikan oleh Ust. Ahmad Hidayat.",
      linkTarget: 'library',
      isRead: false,
    },
    {
      userId: siswa1User.id,
      type: 'assignment',
      title: 'Tugas Baru: Resume Kemukjizatan Al-Qur’an',
      message: 'Batas pengumpulan 4 hari lagi. Unggah jawaban melalui menu Tugas.',
      linkTarget: 'assignments',
      isRead: false,
    },
    {
      userId: siswa1User.id,
      type: 'grade',
      title: 'Nilai Kuis Diterbitkan',
      message: 'Anda meraih nilai 92 pada Kuis Interaktif Eksponen & Logaritma.',
      linkTarget: 'grades',
      isRead: true,
    },
    {
      userId: adminUser.id,
      type: 'approval',
      title: 'Pengajuan Publikasi E-Book Baru',
      message: 'Siti Rahmawati, S.Pd. mengajukan e-book "Fisika Kelas XI: Dinamika Gerak" untuk disetujui.',
      linkTarget: 'approvals',
      isRead: false,
    },
    {
      userId: guru1User.id,
      type: 'comment',
      title: 'Pertanyaan Baru di Forum Diskusi',
      message: 'Muhammad Zaki Pratama bertanya tentang Hadis Shahih Lidzatihi.',
      linkTarget: 'discussions',
      isRead: false,
    },
  ]);

  // 16. Activity Logs
  await db.insert(activityLogs).values([
    {
      userId: adminUser.id,
      action: 'SYSTEM_INIT',
      entityType: 'system',
      entityId: '1',
      details: 'Inisialisasi awal sistem E-Book MA Mafatihul Huda Cipari Cilacap.',
    },
    {
      userId: guru1User.id,
      action: 'PUBLISH_EBOOK',
      entityType: 'ebook',
      entityId: String(ebQuran.id),
      details: "Mempublikasikan e-book Al-Qur'an Hadis Kelas X.",
    },
    {
      userId: siswa1User.id,
      action: 'COMPLETE_QUIZ',
      entityType: 'quiz',
      entityId: String(quizMtk.id),
      details: 'Menyelesaikan Kuis Interaktif Eksponen & Logaritma dengan nilai 92.',
    },
  ]);

  console.log('Seed completed cleanly!');
}
