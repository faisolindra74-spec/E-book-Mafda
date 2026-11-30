export type RoleName = 'admin' | 'guru' | 'siswa';

export interface AuthUser {
  id: number;
  uid: string | null;
  username: string;
  email: string;
  role: RoleName;
  mustChangePassword?: boolean;
  fullName: string;
  pseudonym: string;
  avatarUrl: string;
  xp: number;
  level: number;
  teacherId?: number;
  studentId?: number;
  classId?: number | null;
  className?: string;
  gradeLevel?: string;
  nis?: string;
  nisn?: string;
}

export interface SchoolSettings {
  id?: number;
  schoolName: string;
  appName: string;
  address: string;
  logoUrl: string;
  bannerUrl: string;
  primaryColor: string;
  accentColor: string;
  maxUploadMb: number;
  leaderboardEnabled: boolean;
  demoModeEnabled: boolean;
  aiAssistantEnabled: boolean;
  adminSetupRequired?: boolean;
}

export interface Subject {
  id: number;
  code: string;
  name: string;
  category: string;
  description: string;
  color: string;
}

export interface ClassItem {
  id: number;
  name: string;
  gradeLevel: string;
  rombel: string;
  academicYearId: number;
  homeroomTeacherId: number | null;
  homeroomName?: string | null;
}

export interface AcademicYear {
  id: number;
  name: string;
  curriculum: string;
  isActive: boolean;
}

export interface Semester {
  id: number;
  academicYearId: number;
  name: string;
  isActive: boolean;
}

export interface TeacherAssignmentItem {
  id: number;
  teacherId: number;
  subjectId: number;
  classId: number;
  academicYearId: number;
  subjectName: string;
  className: string;
  teacherUserId: number;
  teacherName: string | null;
}

export interface AcademicOverview {
  academicYears: AcademicYear[];
  semesters: Semester[];
  classes: ClassItem[];
  subjects: Subject[];
  teacherAssignments: TeacherAssignmentItem[];
  teachersList: Array<{
    teacherId: number;
    userId: number;
    nip: string;
    specialization: string;
    fullName: string | null;
  }>;
}

export type BlockType =
  | 'heading'
  | 'subheading'
  | 'paragraph'
  | 'image'
  | 'video'
  | 'audio'
  | 'table'
  | 'diagram'
  | 'latex'
  | 'arabic'
  | 'button_link'
  | 'flashcard'
  | 'accordion'
  | 'glossary'
  | 'summary'
  | 'objectives'
  | 'concept_map'
  | 'practice'
  | 'simulation';

export interface ContentBlock {
  id?: number;
  tempId?: string;
  blockType: BlockType;
  orderIndex: number;
  contentJson: Record<string, any>;
}

export interface EbookChapter {
  id?: number;
  tempId?: string;
  title: string;
  orderIndex: number;
  summary: string;
  blocks: ContentBlock[];
}

export interface EbookSummary {
  id: number;
  title: string;
  slug: string;
  description: string;
  authorName: string;
  authorId: number | null;
  subjectId: number | null;
  subjectName: string;
  subjectColor: string;
  subjectCategory?: string;
  gradeLevel: string;
  classId: number | null;
  semesterName: string;
  category: string;
  format: 'interactive' | 'pdf' | 'epub';
  fileUrl: string;
  coverUrl: string;
  status: 'draft' | 'pending' | 'published' | 'rejected' | 'archived';
  reviewNotes: string;
  allowDownload: boolean;
  accessScope: string;
  readCount: number;
  isFavorite?: boolean;
  progressPercent?: number;
  lastChapterId?: number | null;
  lastPage?: number;
  durationSeconds?: number;
  createdAt: string;
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  linkTarget: string;
  isRead: boolean;
  createdAt: string;
}
