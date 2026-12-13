import Image from 'next/image';
import type { ImageRef } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { imageSource, isUsableImageUrl } from '@/lib/images';

interface Props {
  image: Partial<ImageRef> | null | undefined;
  /** Responsive sizes hint, e.g. "(min-width: 1024px) 50vw, 100vw". */
  sizes: string;
  /** Only for the LCP image (first hero). */
  priority?: boolean;
  /** Classes for the wrapper; give it a size/aspect ratio (e.g. "aspect-[4/3] w-full"). */
  className?: string;
  imgClassName?: string;
  fit?: 'cover' | 'contain';
  /** Override alt (e.g. decorative images inside a link that already has text). */
  alt?: string;
}

/** Admin image (Drive media via the API) rendered with next/image; renders nothing for a bad URL. */
export function CmsImage({ image, sizes, priority = false, className, imgClassName, fit = 'cover', alt }: Props) {
  const url = image?.url;
  if (!isUsableImageUrl(url)) return null;
  return (
    <div className={cn('relative overflow-hidden', className)}>
      <Image
        {...imageSource(url)}
        alt={alt ?? image?.alt ?? ''}
        fill
        sizes={sizes}
        priority={priority}
        className={cn(fit === 'cover' ? 'object-cover' : 'object-contain', imgClassName)}
      />
    </div>
  );
}
