import Icon from './Icon.jsx';

/* Shows the real image when `src` is provided, otherwise a branded
   placeholder tile so the layout looks complete in the demo. */
export default function Placeholder({ src, alt = '', label = 'Photo coming soon', icon = 'image', ratio = '4 / 3', pos, className = '', rounded = true }) {
  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        loading="lazy"
        className={`ph-img ${className}`}
        style={{
          aspectRatio: ratio,
          borderRadius: rounded ? undefined : 0,
          objectPosition: pos || undefined,
        }}
      />
    );
  }
  return (
    <div
      className={`ph ${className}`}
      style={{ aspectRatio: ratio, borderRadius: rounded ? undefined : 0 }}
      role="img"
      aria-label={alt || label}
    >
      <Icon name={icon} size={34} />
      <span>{label}</span>
    </div>
  );
}
