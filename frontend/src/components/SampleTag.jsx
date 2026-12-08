import { SHOW_SAMPLE_TAGS } from '../data/siteData.js';

export default function SampleTag({ label = 'Sample' }) {
  if (!SHOW_SAMPLE_TAGS) return null;
  return <span className="sample-tag">{label}</span>;
}
