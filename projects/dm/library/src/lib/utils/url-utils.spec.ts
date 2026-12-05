import { extractYouTubeVideoId, prefixKitchenUrl } from './url-utils';

describe('url-utils', () => {
  describe('extractYouTubeVideoId', () => {
    it('should return null if url is null or undefined', () => {
      expect(extractYouTubeVideoId(null)).toBeNull();
      expect(extractYouTubeVideoId(undefined)).toBeNull();
      expect(extractYouTubeVideoId('')).toBeNull();
    });

    it('should extract video ID from standard youtube watch URL', () => {
      expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(
        'dQw4w9WgXcQ',
      );
      expect(extractYouTubeVideoId('http://youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    });

    it('should extract video ID from youtu.be short URL', () => {
      expect(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
      expect(extractYouTubeVideoId('http://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    });

    it('should extract video ID from embed URL', () => {
      expect(extractYouTubeVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe(
        'dQw4w9WgXcQ',
      );
    });

    it('should extract video ID from URL with additional parameters', () => {
      expect(
        extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&feature=youtu.be'),
      ).toBe('dQw4w9WgXcQ');
      expect(
        extractYouTubeVideoId('https://www.youtube.com/watch?feature=youtu.be&v=dQw4w9WgXcQ'),
      ).toBe('dQw4w9WgXcQ');
    });

    it('should return the original string if it does not match a youtube URL', () => {
      expect(extractYouTubeVideoId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
      expect(extractYouTubeVideoId('  dQw4w9WgXcQ  ')).toBe('dQw4w9WgXcQ');
    });
  });

  describe('prefixKitchenUrl', () => {
    it('should return empty string for empty input', () => {
      expect(prefixKitchenUrl('')).toBe('');
    });

    it('should preserve external, mailto, and hash links', () => {
      expect(prefixKitchenUrl('https://example.com/foo')).toBe('https://example.com/foo');
      expect(prefixKitchenUrl('http://example.com/foo')).toBe('http://example.com/foo');
      expect(prefixKitchenUrl('mailto:hi@delishamarie.com')).toBe('mailto:hi@delishamarie.com');
      expect(prefixKitchenUrl('#respond')).toBe('#respond');
    });

    it('should prefix relative kitchen paths idempotently', () => {
      expect(prefixKitchenUrl('/recipes/dinner')).toBe('/kitchen/recipes/dinner');
      expect(prefixKitchenUrl('recipe/chocolate-cake')).toBe('/kitchen/recipe/chocolate-cake');
      expect(prefixKitchenUrl('/kitchen')).toBe('/kitchen');
      expect(prefixKitchenUrl('/kitchen/recipes/dinner')).toBe('/kitchen/recipes/dinner');
    });
  });
});
