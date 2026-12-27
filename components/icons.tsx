"use client";

import { SVGProps } from "react";
import type { PlaylistService } from "@/lib/services";

export function SpotifyLogo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />
    </svg>
  );
}

export function AppleLogo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
    </svg>
  );
}

export function AppleMusicLogo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M23.994 6.124a9.23 9.23 0 00-.24-2.19c-.317-1.31-1.062-2.31-2.18-3.043a5.022 5.022 0 00-1.877-.726 10.496 10.496 0 00-1.564-.15c-.04-.003-.083-.01-.124-.013H5.986c-.152.01-.303.017-.455.026-.747.043-1.49.123-2.193.4-1.336.53-2.3 1.452-2.865 2.78-.192.448-.292.925-.363 1.408-.056.392-.088.785-.1 1.18 0 .032-.007.062-.01.093v12.223c.01.14.017.283.027.424.05.815.154 1.624.497 2.373.65 1.42 1.738 2.353 3.234 2.802.42.127.856.187 1.293.228.555.053 1.11.06 1.667.06h11.03a12.5 12.5 0 001.57-.1c.822-.107 1.596-.35 2.296-.81a5.046 5.046 0 001.88-2.207c.186-.42.293-.87.37-1.324.113-.675.138-1.358.137-2.04-.002-3.8 0-7.595-.003-11.393zm-6.423 3.99v5.712c0 .417-.058.827-.244 1.206-.29.59-.76.962-1.388 1.14-.35.1-.706.157-1.07.173-.95.042-1.8-.228-2.403-.96-.63-.767-.7-1.76-.185-2.6.537-.876 1.39-1.26 2.386-1.35.412-.04.824-.025 1.237-.025.122 0 .244-.01.37-.016V9.334a.657.657 0 00-.07-.003c-1.47.203-2.935.418-4.4.638-1.075.161-2.15.334-3.222.504-.027.004-.05.018-.076.027v7.682c0 .2-.012.4-.052.597-.218 1.08-.994 1.78-2.076 1.972-.492.087-.99.077-1.482-.02-.96-.19-1.64-.74-1.964-1.66-.193-.55-.193-1.108-.023-1.664.32-1.045 1.075-1.65 2.095-1.9.496-.12 1-.147 1.508-.12.076.003.153.02.236.03V8.052c0-.166.018-.33.06-.49.103-.39.39-.617.768-.685.33-.06.666-.1.998-.15l4.155-.615c1.092-.162 2.183-.327 3.275-.488.376-.055.753-.106 1.13-.16.727-.103.988.195.988.933v3.717z" />
    </svg>
  );
}

export function DeezerLogo(props: SVGProps<SVGSVGElement>) {
  // Deezer equalizer-bars mark (simplified)
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M18.81 4.16v3.03H24V4.16h-5.19zM6.27 8.38v3.027h5.189V8.38h-5.19zm12.54 0v3.027H24V8.38h-5.19zM0 12.594v3.027h5.19v-3.027H0zm6.27 0v3.027h5.189v-3.027h-5.19zm6.271 0v3.027h5.19v-3.027h-5.19zm6.27 0v3.027H24v-3.027h-5.19zM0 16.81v3.029h5.19v-3.03H0zm6.27 0v3.029h5.189v-3.03h-5.19zm6.271 0v3.029h5.19v-3.03h-5.19zm6.27 0v3.029H24v-3.03h-5.19z" />
    </svg>
  );
}

export function YouTubeMusicLogo(props: SVGProps<SVGSVGElement>) {
  // YouTube Music circle-play mark
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M12 0C5.376 0 0 5.376 0 12s5.376 12 12 12 12-5.376 12-12S18.624 0 12 0zm0 19.104c-3.924 0-7.104-3.18-7.104-7.104S8.076 4.896 12 4.896s7.104 3.18 7.104 7.104-3.18 7.104-7.104 7.104zm0-13.332c-3.432 0-6.228 2.796-6.228 6.228S8.568 18.228 12 18.228s6.228-2.796 6.228-6.228S15.432 5.772 12 5.772zM9.684 15.54V8.46L15.816 12l-6.132 3.54z" />
    </svg>
  );
}

export function AmazonMusicLogo(props: SVGProps<SVGSVGElement>) {
  // Amazon Music note-and-smile mark (simplified)
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M9.5 15.5V4.8l8.2-1.4v10.4" />
      <circle cx="7.3" cy="15.7" r="2.2" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="14" r="2.2" fill="currentColor" stroke="none" />
      <path d="M3.5 19.6c2.6 1.5 5.5 2.3 8.5 2.3s5.9-.8 8.5-2.3" strokeWidth="1.7" />
    </svg>
  );
}

export function TidalLogo(props: SVGProps<SVGSVGElement>) {
  // TIDAL diamond mark
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M12.012 3.992L8.008 7.996 4.004 3.992 0 7.996l4.004 4.004L8.008 8l4.004 4.004L8.008 16.008l4.004 4.004 4.004-4.004L12.012 12l4.004-4.004-4.004-4.004zm4.004 4.004l4.004-4.004L24.023 8l-4.004 4.004-4.003-4.008z" />
    </svg>
  );
}

export function MusicNote(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  );
}



export const SERVICE_LOGO: Record<
  PlaylistService,
  (props: SVGProps<SVGSVGElement>) => React.JSX.Element
> = {
  spotify: SpotifyLogo,
  apple: AppleLogo,
  tidal: TidalLogo,
  youtube: YouTubeMusicLogo,
  deezer: DeezerLogo,
};
