import { Download } from 'lucide-react';
import { platform } from '@nexus/platform';
import { API_BASE } from '../../lib/apiBase';
import { useMetaQuery } from '../auth/hooks';

/**
 * "Download the desktop app" link for the browser version. Hidden inside the desktop app
 * itself and when the API has no installer to offer (see DESKTOP_DOWNLOAD_URL / DESKTOP_INSTALLER_DIR).
 */
export function DesktopDownloadButton() {
  const { data: meta } = useMetaQuery();
  if (platform.kind === 'desktop' || !meta?.desktopDownloadAvailable) return null;

  return (
    <a
      href={`${API_BASE}/downloads/desktop`}
      download
      title="Unduh installer aplikasi desktop untuk Windows, lalu jalankan untuk memasang"
      className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg bg-brand px-4 text-body font-medium text-white transition-colors hover:bg-brand-hover [&_svg]:h-4 [&_svg]:w-4"
    >
      <Download />
      <span className="max-sm:hidden">Unduh app desktop</span>
      <span className="sm:hidden">Desktop</span>
    </a>
  );
}
