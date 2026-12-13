import { describe, expect, it } from 'vitest';
import { MEDIA_ID_RX, buildMediaName, isSafeSvg, isValidMediaName, mediaUrl, mimeForName, slugifyBase, withSuffix } from './names';

describe('media names', () => {
  it('validates the naming convention', () => {
    expect(isValidMediaName('home-hero-shop-india-desktop.webp')).toBe(true);
    expect(isValidMediaName('brand-logo-primary.svg')).toBe(true);
    expect(isValidMediaName('Home Hero.webp')).toBe(false);
    expect(isValidMediaName('home--hero.webp')).toBe(false);
    expect(isValidMediaName('home-hero.exe')).toBe(false);
    expect(isValidMediaName('home-hero')).toBe(false);
  });

  it('builds convention names with folder prefix and the real extension', () => {
    expect(buildMediaName('home', 'webp', undefined, 'IMG 1234 (Final).JPG')).toBe('home-img-1234-final.webp');
    expect(buildMediaName('banners', 'jpeg', 'banners-home-hero-sale-desktop')).toBe('banners-home-hero-sale-desktop.jpg');
    expect(buildMediaName('stores', 'svg', 'logo-generic-fashion.svg')).toBe('stores-logo-generic-fashion.svg');
    expect(buildMediaName('misc', 'png', '', '!!!.png')).toBe('misc-image.png');
    expect(slugifyBase('Café Déjà vu.png')).toBe('cafe-deja-vu');
  });

  it('adds numeric suffixes and maps mime types', () => {
    expect(withSuffix('home-hero.webp', 2)).toBe('home-hero-2.webp');
    expect(mimeForName('a.svg')).toBe('image/svg+xml');
    expect(mimeForName('a.jpg')).toBe('image/jpeg');
  });

  it('rejects unsafe SVG', () => {
    expect(isSafeSvg('<svg><rect/></svg>')).toBe(true);
    expect(isSafeSvg('<svg><script>x</script></svg>')).toBe(false);
    expect(isSafeSvg('<svg onload="x()"></svg>')).toBe(false);
    expect(isSafeSvg('<svg><a href="javascript:x"></a></svg>')).toBe(false);
  });

  it('builds public URLs and accepts only known id shapes', () => {
    expect(mediaUrl('http://api.test/', 'abc_DEF-1234567')).toBe('http://api.test/api/media/abc_DEF-1234567');
    expect(MEDIA_ID_RX.test('local:0a1b2c.webp')).toBe(true);
    expect(MEDIA_ID_RX.test('1AbCdEfGhIjKlMnOp')).toBe(true);
    expect(MEDIA_ID_RX.test('../etc/passwd')).toBe(false);
    expect(MEDIA_ID_RX.test('local:../x.webp')).toBe(false);
  });
});
