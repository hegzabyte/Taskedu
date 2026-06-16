# Requirements Document

## Introduction

Bu özellik, mevcut Node.js/TypeScript + React/TypeScript monorepo uygulamasındaki öğrenci ve öğretmen taraflı dosya görüntüleme, erişim yetkisi ve arayüz sorunlarını giderir. Kapsam: backend yetkilendirme katmanındaki öğrenci erişim hataları, DOCX/INO/PDF gibi dosya türlerine özel önizleme davranışları, öğrenci silme yetkisi engeli, öğretmen tarafına görüntüleme desteği, kullanıcı odaklı UI yenileme ve giriş ekranındaki placeholder temizliği.

## Glossary

- **System**: Uygulamanın tamamı (backend + frontend)
- **FileRouter**: Backend `/api/files/:fileId/*` route'larını yöneten Express router
- **AuthorizeFile**: Dosya erişim yetkisini kontrol eden middleware (`authorizeFile.ts`)
- **FileAccessService**: `canUserAccessFile`, `canStudentAccessFile`, `canTeacherAccessFile` fonksiyonlarını barındıran servis
- **FilePreviewLib**: Frontend `src/lib/filePreview.ts` — `getFilePreviewType`, `getFileDownloadUrl` fonksiyonları
- **CodeViewer**: Frontend `.ino`, `.js`, `.ts` vb. kod dosyalarını görüntüleyen modal bileşen
- **PdfPreviewModal**: Frontend PDF dosyalarını `<iframe>` ile görüntüleyen modal bileşen
- **StudentPage**: Öğrencinin derslerini ve yüklediği dosyaları görüntülediği `StudentPage.tsx` sayfası
- **ClassPage**: Öğretmenin sınıf dosyalarını yönettiği `ClassPage.tsx` sayfası
- **FileList**: Öğretmen tarafında dosya listesini render eden `FileList.tsx` bileşeni
- **LoginPage**: Kullanıcı girişini sağlayan `LoginPage.tsx` sayfası
- **ContentEndpoint**: `GET /api/files/:fileId/content` endpoint'i — kod/TXT içerik okuma
- **DownloadEndpoint**: `GET /api/files/:fileId/download` endpoint'i — dosya indirme/stream
- **Student**: `userRole === 'student'` olan kullanıcı
- **Teacher**: `userRole === 'teacher'` olan kullanıcı

---

## Requirements

### Requirement 1: Öğrenci — INO ve Kod Dosyası İçerik Erişimi

**User Story:** As a Student, I want to view .ino and other code files I uploaded, so that I can review my homework without downloading it.

#### Acceptance Criteria

1. WHEN a Student requests `GET /api/files/:fileId/content` for a file in the Student's own folder, THE ContentEndpoint SHALL return HTTP 200 with the file content.
2. WHEN the `getFileContent` function receives a request from a Student, THE FilePreviewService SHALL verify access via `canStudentAccessFile` instead of comparing `row.teacher_id` to the caller's ID.
3. IF a Student requests content for a file that is not in any of the Student's authorized folders, THEN THE ContentEndpoint SHALL return HTTP 403.
4. THE FileAccessService SHALL grant a Student access to a file when the file's `folder_id` is an ancestor-or-equal of any `student_folder_id` belonging to that Student.

---

### Requirement 2: Öğrenci — DOCX Dosyası Görüntüleme

**User Story:** As a Student, I want to view DOCX files in the browser, so that I don't have to download them to read them.

#### Acceptance Criteria

1. WHEN a Student double-clicks a `.docx` file, THE StudentPage SHALL open the file for inline viewing using an external viewer URL (e.g. Google Docs Viewer) rather than triggering a download.
2. THE FilePreviewLib SHALL map the `.docx` extension to a preview type of `'office'` instead of `'download'`.
3. WHEN the preview type is `'office'`, THE StudentPage SHALL open a modal or new tab displaying the file via an external online document viewer.
4. THE FilePreviewLib `getFilePreviewType` function SHALL return `'office'` for `.docx`, `.doc`, `.xls`, `.xlsx`, `.ppt`, `.pptx` extensions.

---

### Requirement 3: Öğrenci — PDF Görüntüleme Doğrulaması

**User Story:** As a Student, I want PDF files to open in the browser viewer, so that I can read them without downloading.

#### Acceptance Criteria

1. WHEN a Student double-clicks a `.pdf` file, THE StudentPage SHALL open `PdfPreviewModal` with the file's authenticated download URL.
2. THE PdfPreviewModal SHALL render the PDF inline using an `<iframe>` or `<embed>` element pointing to the authenticated URL.
3. WHEN the DownloadEndpoint serves a `.pdf` file, THE FileRouter SHALL set `Content-Disposition` to `inline` so browsers render it rather than download it.

---

### Requirement 4: Öğrenci — Silme Butonunun Kaldırılması

**User Story:** As a system administrator, I want students to be unable to delete files, so that homework submissions are preserved.

#### Acceptance Criteria

1. THE StudentPage SHALL NOT render a delete button for any file row in the file list.
2. WHEN a Student sends `DELETE /api/files/:fileId`, THE AuthorizeFile middleware SHALL return HTTP 403 with error code `FORBIDDEN`.
3. THE AuthorizeFile middleware SHALL check `req.method === 'DELETE'` and, if the requesting user is a Student, SHALL reject the request regardless of file ownership.

---

### Requirement 5: Dosya Görüntüleme — Çift Tıklama ile Açma

**User Story:** As a Student, I want to open a file by double-clicking it, so that the interaction feels natural and the view button is not needed.

#### Acceptance Criteria

1. THE StudentPage SHALL NOT render a "Görüntüle" (View) button in the file action column.
2. WHEN a Student double-clicks a file row, THE StudentPage SHALL invoke the preview handler for that file.
3. WHEN a Student single-clicks a file row, THE StudentPage SHALL NOT open any modal or preview.
4. WHERE the file type maps to `'download'`, WHEN a Student double-clicks the file row, THE StudentPage SHALL open the file download URL in a new browser tab.

---

### Requirement 6: Öğretmen — Dosya Görüntüleme Desteği

**User Story:** As a Teacher, I want to preview files without downloading them, so that I can quickly review student submissions.

#### Acceptance Criteria

1. THE FileList component SHALL render a "Görüntüle" (Preview) button for every file whose `getFilePreviewType` result is NOT `'download'`.
2. WHEN a Teacher clicks the "Görüntüle" button, THE ClassPage SHALL open the appropriate preview modal (CodeViewer, PdfPreviewModal, ImagePreviewModal, VideoPreviewModal, AudioPreviewModal, or office viewer) based on the file's preview type.
3. WHEN a Teacher double-clicks a file row in FileList, THE ClassPage SHALL also open the appropriate preview modal.
4. THE FileList component SHALL continue to provide a download action for all file types.
5. WHEN the preview type is `'office'`, THE ClassPage SHALL open an external document viewer URL in a new browser tab.

---

### Requirement 7: Arayüz — Kullanıcı Odaklı Dosya Listesi UI

**User Story:** As a user, I want the file list interface to feel modern and user-friendly, so that it is easy to navigate and visually appealing.

#### Acceptance Criteria

1. THE FileList component SHALL display a file-type icon (emoji or SVG) next to each file name based on the file extension.
2. THE StudentPage file list section SHALL use a card-based layout with rounded corners, subtle shadows, and adequate padding instead of a raw HTML table.
3. THE FileList component SHALL highlight the hovered file row with a visible background color change.
4. WHEN the file list is empty, THE StudentPage SHALL display an illustrative empty-state message with an icon.
5. THE StudentPage file list SHALL display file metadata (name, size, category badge, upload date) in a clear, scannable format.
6. THE ClassPage FileList SHALL apply the same card-based visual improvements as the StudentPage.

---

### Requirement 9: Öğretmen — İndirme Kayıt Yeri Seçimi

**User Story:** As a Teacher, I want to choose where to save a file when I download it, so that I can organize my downloads intentionally.

#### Acceptance Criteria

1. WHEN a Teacher clicks the "İndir" (Download) button for any file, THE FilePreviewLib `openFileDownload` function SHALL first attempt to invoke the browser's `showSaveFilePicker` API to let the user choose the save location and file name.
2. IF the browser does not support `showSaveFilePicker` (e.g. Firefox, Safari), THE `openFileDownload` function SHALL fall back to the existing blob-download behavior (creating an anchor element and clicking it).
3. IF the user cancels the save picker dialog, THE `openFileDownload` function SHALL NOT trigger any download and SHALL silently return.
4. WHEN `showSaveFilePicker` is used, THE suggested file name SHALL be `{displayName}{fileExtension}` (same as the existing download behavior).
5. THE fallback behavior SHALL remain identical to the current implementation — fetch as blob, create object URL, click anchor, revoke URL.

---

### Requirement 10: Öğretmen — Ortak Ders/Sınıf Dosyalarına Erişim

**User Story:** As a Teacher who shares a class or subject with another teacher, I want to see and manage all files uploaded to that class, so that I can review student submissions for the subjects I teach.

#### Acceptance Criteria

1. WHEN a Teacher is assigned to a class via `teacher_class_subjects` (i.e. a row exists with `teacher_id = X` and `class_id = Y`), THE `authorizeClass` middleware SHALL grant that Teacher access to `GET /api/classes/:classId/files` and `POST /api/classes/:classId/files` even if `classes.teacher_id !== X`.
2. THE `authorizeClass` middleware SHALL check BOTH `classes.teacher_id = teacherId` AND `teacher_class_subjects` table for a matching row; access is granted if either condition is true.
3. WHEN a Teacher authorized via `teacher_class_subjects` updates or deletes a file, THE `updateFileMetadata` and `deleteFile` service functions SHALL accept that Teacher's ID as authorized, not only the original class creator.
4. THE `updateFileMetadata` service SHALL perform authorization via `teacher_class_subjects` lookup instead of comparing `classes.teacher_id` directly.
5. THE `deleteFile` service SHALL perform authorization via `teacher_class_subjects` lookup instead of comparing `classes.teacher_id` directly.
6. WHEN a Teacher is not in `teacher_class_subjects` for a class and is not the class creator, THE system SHALL still return HTTP 403 for all file operations on that class.

---

### Requirement 8: Giriş Ekranı — Kullanıcı Adı Placeholder Temizliği

**User Story:** As a user, I want the username input to be empty with a generic placeholder, so that I am not misled by pre-filled example data.

#### Acceptance Criteria

1. THE LoginPage username input SHALL have an empty `value` on initial render (no pre-filled text).
2. THE LoginPage username input `placeholder` attribute SHALL contain a generic hint such as "Kullanıcı adınızı girin" and SHALL NOT contain any real person's name (e.g. "yusuf durgun", "yusuf.durgun").
3. WHEN the LoginPage component mounts, THE LoginPage username state SHALL be initialized to an empty string `""`.
