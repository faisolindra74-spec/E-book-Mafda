import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. Roles
export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(), // 'admin' | 'guru' | 'siswa'
  description: text('description').notNull().default(''),
});

// 2. Users
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(), // Firebase Auth UID (nullable for username/NISN accounts until linked)
  username: text('username').notNull().unique(), // username / NIP / NIS / NISN / email
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  roleId: integer('role_id')
    .references(() => roles.id)
    .notNull(),
  isActive: boolean('is_active').notNull().default(true),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 3. Profiles
export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  fullName: text('full_name').notNull(),
  pseudonym: text('pseudonym').notNull().default(''),
  avatarUrl: text('avatar_url').notNull().default(''),
  phone: text('phone').notNull().default(''),
  address: text('address').notNull().default(''),
  bio: text('bio').notNull().default(''),
  xp: integer('xp').notNull().default(0),
  level: integer('level').notNull().default(1),
  dailyReadGoalMinutes: integer('daily_read_goal_minutes').notNull().default(20),
  todayReadMinutes: integer('today_read_minutes').notNull().default(0),
});

// 4. Academic Years
export const academicYears = pgTable('academic_years', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(), // e.g. '2025/2026'
  curriculum: text('curriculum').notNull().default('Kurikulum Merdeka Madrasah'),
  isActive: boolean('is_active').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. Semesters
export const semesters = pgTable('semesters', {
  id: serial('id').primaryKey(),
  academicYearId: integer('academic_year_id')
    .references(() => academicYears.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(), // 'Ganjil' | 'Genap'
  isActive: boolean('is_active').notNull().default(false),
});

// 6. Classes
export const classes = pgTable('classes', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(), // e.g. 'X IPA 1'
  gradeLevel: text('grade_level').notNull(), // 'X' | 'XI' | 'XII'
  rombel: text('rombel').notNull().default('1'), // e.g. 'IPA 1', 'IPS 1', 'Keagamaan'
  academicYearId: integer('academic_year_id')
    .references(() => academicYears.id, { onDelete: 'cascade' })
    .notNull(),
  homeroomTeacherId: integer('homeroom_teacher_id').references(() => users.id, {
    onDelete: 'set null',
  }),
});

// 7. Teachers
export const teachers = pgTable('teachers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  nip: text('nip').notNull().default(''),
  specialization: text('specialization').notNull().default(''),
  status: text('status').notNull().default('Aktif'),
});

// 8. Students
export const students = pgTable('students', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  nis: text('nis').notNull().unique(),
  nisn: text('nisn').notNull().unique(),
  classId: integer('class_id').references(() => classes.id, { onDelete: 'set null' }),
  enrollmentYear: integer('enrollment_year').notNull().default(2025),
  status: text('status').notNull().default('Aktif'),
});

// 9. Class Members
export const classMembers = pgTable(
  'class_members',
  {
    id: serial('id').primaryKey(),
    classId: integer('class_id')
      .references(() => classes.id, { onDelete: 'cascade' })
      .notNull(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    academicYearId: integer('academic_year_id')
      .references(() => academicYears.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (t) => [uniqueIndex('class_members_unique_idx').on(t.classId, t.studentId, t.academicYearId)]
);

// 10. Subjects
export const subjects = pgTable('subjects', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull().unique(),
  category: text('category').notNull().default('Umum'), // 'PAI & Bahasa Arab' | 'Umum' | 'MIPA' | 'IPS' | 'Keterampilan & Mulok'
  description: text('description').notNull().default(''),
  color: text('color').notNull().default('#047857'),
});

// 11. Teacher Assignments
export const teacherAssignments = pgTable(
  'teacher_assignments',
  {
    id: serial('id').primaryKey(),
    teacherId: integer('teacher_id')
      .references(() => teachers.id, { onDelete: 'cascade' })
      .notNull(),
    subjectId: integer('subject_id')
      .references(() => subjects.id, { onDelete: 'cascade' })
      .notNull(),
    classId: integer('class_id')
      .references(() => classes.id, { onDelete: 'cascade' })
      .notNull(),
    academicYearId: integer('academic_year_id')
      .references(() => academicYears.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (t) => [
    uniqueIndex('teacher_assignments_unique_idx').on(
      t.teacherId,
      t.subjectId,
      t.classId,
      t.academicYearId
    ),
  ]
);

// 12. Ebooks
export const ebooks = pgTable('ebooks', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  authorName: text('author_name').notNull(),
  authorId: integer('author_id')
    .references(() => users.id, { onDelete: 'set null' }),
  subjectId: integer('subject_id')
    .references(() => subjects.id, { onDelete: 'set null' }),
  gradeLevel: text('grade_level').notNull().default('X'), // 'X' | 'XI' | 'XII' | 'Semua'
  classId: integer('class_id').references(() => classes.id, { onDelete: 'set null' }),
  semesterName: text('semester_name').notNull().default('Ganjil'), // 'Ganjil' | 'Genap' | 'Semua'
  category: text('category').notNull().default('Buku Teks Utama'),
  format: text('format').notNull().default('interactive'), // 'interactive' | 'pdf' | 'epub'
  fileUrl: text('file_url').notNull().default(''),
  coverUrl: text('cover_url').notNull().default(''),
  status: text('status').notNull().default('draft'), // 'draft' | 'pending' | 'published' | 'rejected' | 'archived'
  reviewNotes: text('review_notes').notNull().default(''),
  allowDownload: boolean('allow_download').notNull().default(true),
  accessScope: text('access_scope').notNull().default('all'), // 'all' | 'grade' | 'class'
  readCount: integer('read_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 13. Ebook Chapters
export const ebookChapters = pgTable('ebook_chapters', {
  id: serial('id').primaryKey(),
  ebookId: integer('ebook_id')
    .references(() => ebooks.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  orderIndex: integer('order_index').notNull().default(0),
  summary: text('summary').notNull().default(''),
});

// 14. Ebook Contents
export const ebookContents = pgTable('ebook_contents', {
  id: serial('id').primaryKey(),
  chapterId: integer('chapter_id')
    .references(() => ebookChapters.id, { onDelete: 'cascade' })
    .notNull(),
  blockType: text('block_type').notNull(), // heading, subheading, paragraph, image, video, audio, table, diagram, latex, arabic, button_link, flashcard, accordion, glossary, summary, objectives, concept_map, practice, quiz_embed, simulation
  orderIndex: integer('order_index').notNull().default(0),
  contentJson: jsonb('content_json').notNull().default({}),
});

// 15. Reading Progress
export const readingProgress = pgTable(
  'reading_progress',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    ebookId: integer('ebook_id')
      .references(() => ebooks.id, { onDelete: 'cascade' })
      .notNull(),
    lastChapterId: integer('last_chapter_id'),
    lastPage: integer('last_page').notNull().default(1),
    percentComplete: integer('percent_complete').notNull().default(0),
    durationSeconds: integer('duration_seconds').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('reading_progress_user_ebook_idx').on(t.userId, t.ebookId)]
);

// 16. Bookmarks
export const bookmarks = pgTable('bookmarks', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  ebookId: integer('ebook_id')
    .references(() => ebooks.id, { onDelete: 'cascade' })
    .notNull(),
  chapterId: integer('chapter_id'),
  pageNumber: integer('page_number').notNull().default(1),
  label: text('label').notNull().default('Penanda Halaman'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 17. Student Notes
export const studentNotes = pgTable('student_notes', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  ebookId: integer('ebook_id')
    .references(() => ebooks.id, { onDelete: 'cascade' })
    .notNull(),
  chapterId: integer('chapter_id'),
  highlightedText: text('highlighted_text').notNull().default(''),
  noteText: text('note_text').notNull(),
  color: text('color').notNull().default('emerald'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 18. Favorites
export const favorites = pgTable(
  'favorites',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    ebookId: integer('ebook_id')
      .references(() => ebooks.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('favorites_user_ebook_idx').on(t.userId, t.ebookId)]
);

// 19. Quizzes
export const quizzes = pgTable('quizzes', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  subjectId: integer('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  classId: integer('class_id').references(() => classes.id, { onDelete: 'set null' }),
  gradeLevel: text('grade_level').notNull().default('X'),
  ebookId: integer('ebook_id').references(() => ebooks.id, { onDelete: 'set null' }),
  teacherId: integer('teacher_id')
    .references(() => users.id, { onDelete: 'set null' }),
  timeLimitMinutes: integer('time_limit_minutes').notNull().default(30),
  kkm: integer('kkm').notNull().default(75),
  shuffleQuestions: boolean('shuffle_questions').notNull().default(true),
  shuffleOptions: boolean('shuffle_options').notNull().default(true),
  showExplanation: boolean('show_explanation').notNull().default(true),
  isRemedial: boolean('is_remedial').notNull().default(false),
  isEnrichment: boolean('is_enrichment').notNull().default(false),
  status: text('status').notNull().default('published'), // 'draft' | 'published'
  scheduledAt: timestamp('scheduled_at'),
  dueAt: timestamp('due_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 20. Questions (also serves as Bank Soal when quizId is null or reused)
export const questions = pgTable('questions', {
  id: serial('id').primaryKey(),
  quizId: integer('quiz_id').references(() => quizzes.id, { onDelete: 'cascade' }),
  subjectId: integer('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  teacherId: integer('teacher_id').references(() => users.id, { onDelete: 'set null' }),
  questionType: text('question_type').notNull().default('pg'), // 'pg' | 'pg_kompleks' | 'benar_salah' | 'isian' | 'esai' | 'menjodohkan' | 'drag_drop' | 'melengkapi'
  prompt: text('prompt').notNull(),
  optionsJson: jsonb('options_json').notNull().default([]),
  correctAnswerJson: jsonb('correct_answer_json').notNull().default({}),
  explanation: text('explanation').notNull().default(''),
  points: integer('points').notNull().default(10),
  difficulty: text('difficulty').notNull().default('Sedang'), // 'Mudah' | 'Sedang' | 'Sulit'
  orderIndex: integer('order_index').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 21. Quiz Attempts
export const quizAttempts = pgTable('quiz_attempts', {
  id: serial('id').primaryKey(),
  quizId: integer('quiz_id')
    .references(() => quizzes.id, { onDelete: 'cascade' })
    .notNull(),
  studentId: integer('student_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  submittedAt: timestamp('submitted_at'),
  autoScore: integer('auto_score').notNull().default(0),
  manualScore: integer('manual_score').notNull().default(0),
  totalScore: integer('total_score').notNull().default(0),
  maxScore: integer('max_score').notNull().default(100),
  status: text('status').notNull().default('in_progress'), // 'in_progress' | 'submitted' | 'graded'
  isPassed: boolean('is_passed').notNull().default(false),
});

// 22. Answers
export const answers = pgTable('answers', {
  id: serial('id').primaryKey(),
  attemptId: integer('attempt_id')
    .references(() => quizAttempts.id, { onDelete: 'cascade' })
    .notNull(),
  questionId: integer('question_id')
    .references(() => questions.id, { onDelete: 'cascade' })
    .notNull(),
  responseJson: jsonb('response_json').notNull().default({}),
  isCorrect: boolean('is_correct'),
  earnedPoints: integer('earned_points').notNull().default(0),
  teacherFeedback: text('teacher_feedback').notNull().default(''),
});

// 23. Assignments
export const assignments = pgTable('assignments', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  subjectId: integer('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  classId: integer('class_id').references(() => classes.id, { onDelete: 'set null' }),
  gradeLevel: text('grade_level').notNull().default('X'),
  teacherId: integer('teacher_id').references(() => users.id, { onDelete: 'set null' }),
  dueAt: timestamp('due_at'),
  maxScore: integer('max_score').notNull().default(100),
  attachmentUrl: text('attachment_url').notNull().default(''),
  status: text('status').notNull().default('published'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 24. Submissions
export const submissions = pgTable('submissions', {
  id: serial('id').primaryKey(),
  assignmentId: integer('assignment_id')
    .references(() => assignments.id, { onDelete: 'cascade' })
    .notNull(),
  studentId: integer('student_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  contentText: text('content_text').notNull().default(''),
  fileUrl: text('file_url').notNull().default(''),
  fileName: text('file_name').notNull().default(''),
  submittedAt: timestamp('submitted_at').defaultNow().notNull(),
  score: integer('score'),
  feedback: text('feedback').notNull().default(''),
  status: text('status').notNull().default('submitted'), // 'submitted' | 'graded' | 'late'
});

// 25. Grades
export const grades = pgTable('grades', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  subjectId: integer('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  sourceType: text('source_type').notNull().default('quiz'), // 'quiz' | 'assignment' | 'manual'
  sourceId: integer('source_id'),
  title: text('title').notNull(),
  score: integer('score').notNull().default(0),
  kkm: integer('kkm').notNull().default(75),
  notes: text('notes').notNull().default(''),
  gradedBy: integer('graded_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 26. Notifications
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull().default('info'), // ebook, assignment, quiz, grade, announcement, comment, approval
  title: text('title').notNull(),
  message: text('message').notNull(),
  linkTarget: text('link_target').notNull().default('dashboard'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 27. Announcements
export const announcements = pgTable('announcements', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  targetRole: text('target_role').notNull().default('all'), // 'all' | 'guru' | 'siswa'
  classId: integer('class_id').references(() => classes.id, { onDelete: 'set null' }),
  authorId: integer('author_id').references(() => users.id, { onDelete: 'set null' }),
  isPinned: boolean('is_pinned').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 28. Discussions
export const discussions = pgTable('discussions', {
  id: serial('id').primaryKey(),
  subjectId: integer('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  classId: integer('class_id').references(() => classes.id, { onDelete: 'set null' }),
  ebookId: integer('ebook_id').references(() => ebooks.id, { onDelete: 'set null' }),
  parentId: integer('parent_id'),
  authorId: integer('author_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull().default(''),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 29. Achievements
export const achievements = pgTable('achievements', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  icon: text('icon').notNull().default('award'),
  xpReward: integer('xp_reward').notNull().default(50),
  earnedAt: timestamp('earned_at').defaultNow().notNull(),
});

// 30. Activity Logs
export const activityLogs = pgTable('activity_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull().default('system'),
  entityId: text('entity_id').notNull().default(''),
  details: text('details').notNull().default(''),
  ipAddress: text('ip_address').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 31. School Settings
export const schoolSettings = pgTable('school_settings', {
  id: serial('id').primaryKey(),
  schoolName: text('school_name').notNull().default('MA Mafatihul Huda Cipari, Cilacap'),
  appName: text('app_name').notNull().default('E-Book MA Mafatihul Huda'),
  address: text('address').notNull().default('Jl. Raya Cipari, Kec. Cipari, Kab. Cilacap, Jawa Tengah'),
  logoUrl: text('logo_url')
    .notNull()
    .default('/src/assets/images/logo_ma_mafatihul_huda_1796047955717.jpg'),
  bannerUrl: text('banner_url')
    .notNull()
    .default('/src/assets/images/hero_madrasah_banner_1796047956150.jpg'),
  primaryColor: text('primary_color').notNull().default('#047857'),
  accentColor: text('accent_color').notNull().default('#C99A3E'),
  maxUploadMb: integer('max_upload_mb').notNull().default(25),
  leaderboardEnabled: boolean('leaderboard_enabled').notNull().default(true),
  demoModeEnabled: boolean('demo_mode_enabled').notNull().default(true),
  aiAssistantEnabled: boolean('ai_assistant_enabled').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  role: one(roles, { fields: [users.roleId], references: [roles.id] }),
  profile: one(profiles, { fields: [users.id], references: [profiles.userId] }),
  teacher: one(teachers, { fields: [users.id], references: [teachers.userId] }),
  student: one(students, { fields: [users.id], references: [students.userId] }),
  readingProgress: many(readingProgress),
  notifications: many(notifications),
  achievements: many(achievements),
}));

export const ebooksRelations = relations(ebooks, ({ one, many }) => ({
  subject: one(subjects, { fields: [ebooks.subjectId], references: [subjects.id] }),
  author: one(users, { fields: [ebooks.authorId], references: [users.id] }),
  chapters: many(ebookChapters),
}));

export const ebookChaptersRelations = relations(ebookChapters, ({ one, many }) => ({
  ebook: one(ebooks, { fields: [ebookChapters.ebookId], references: [ebooks.id] }),
  contents: many(ebookContents),
}));

export const ebookContentsRelations = relations(ebookContents, ({ one }) => ({
  chapter: one(ebookChapters, { fields: [ebookContents.chapterId], references: [ebookChapters.id] }),
}));

export const quizzesRelations = relations(quizzes, ({ one, many }) => ({
  subject: one(subjects, { fields: [quizzes.subjectId], references: [subjects.id] }),
  questions: many(questions),
  attempts: many(quizAttempts),
}));
