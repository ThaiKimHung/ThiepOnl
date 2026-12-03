import { Card } from '../card/Card';
import type { TemplateRenderProps } from './types';
/** Card selects the source-derived renderer for the invio: key and preserves the legacy path. */
export default function TemplateHost(props: TemplateRenderProps) { return <Card {...props} />; }
