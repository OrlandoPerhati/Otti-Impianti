import { supabase } from '@/lib/supabase';
import { smallerPhoto } from '@/lib/photoSize';

export type ReportPhotoPhase = 'after';

export type LocalReportPhoto = {
  uri: string;
  phase: ReportPhotoPhase;
  mimeType?: string | null;
  fileName?: string | null;
};

function extension(photo: LocalReportPhoto) {
  const mime = photo.mimeType || '';

  if (mime.includes('png')) return 'png';
  if (mime.includes('webp')) return 'webp';

  const fromName = photo.fileName?.split('.').pop()?.toLowerCase();

  return fromName && ['jpg', 'jpeg', 'png', 'webp'].includes(fromName)
    ? fromName
    : 'jpg';
}

function randomId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random()
    .toString(36)
    .slice(2)}`;
}

export async function uploadReportPhotos(input: {
  reportId: string;
  workerId: string;
  photos: LocalReportPhoto[];
}) {
  // error is the original problem; the screen words it in the user's language.
  const failures: Array<{ photo: LocalReportPhoto; error: unknown }> = [];

  // New reports only upload after-work photos. Multiple photos are allowed.
  const afterPhotos = input.photos.filter(
    (photo) => photo.phase === 'after'
  );

  for (const photo of afterPhotos) {
    let uploadedPath: string | null = null;

    try {
      const response = await fetch(photo.uri);
      const original = await response.arrayBuffer();
      const smaller = await smallerPhoto(photo.uri, original.byteLength);

      const ext = smaller ? 'jpg' : extension(photo);
      const path = `${input.workerId}/${input.reportId}/${photo.phase}-${randomId()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('report-photos')
        .upload(path, smaller ? await smaller.arrayBuffer() : original, {
          contentType: smaller
            ? 'image/jpeg'
            : photo.mimeType || (ext === 'png' ? 'image/png' : 'image/jpeg'),
          upsert: false
        });

      if (uploadError) throw uploadError;

      uploadedPath = path;

      const { error: registerError } = await supabase.rpc(
        'register_report_photo',
        {
          p_report_id: input.reportId,
          p_storage_path: path,
          p_phase: photo.phase
        }
      );

      if (registerError) throw registerError;

      uploadedPath = null;
    } catch (e) {
      // If storage upload succeeded but database registration failed, clean up the
      // unregistered file so it does not become an orphan in private storage.
      if (uploadedPath) {
        try {
          await supabase.storage.from('report-photos').remove([uploadedPath]);
        } catch { /* Keep the original failure available for retry. */ }
      }

      failures.push({ photo, error: e });
    }
  }

  return failures;
}

export async function signedReportPhotoUrl(path: string) {
  const { data, error } = await supabase.storage
    .from('report-photos')
    .createSignedUrl(path, 300);

  if (error) throw error;

  return data.signedUrl;
}
