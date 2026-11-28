import {MotionInput, RawInput, SPEC_BRAND, Template} from '../types';

/**
 * Accepts either the flat DF input (config.schema.json "flat" form) or the spec R01 nested form
 * ({metricCounter:{...}} / {kineticTypography:{...}}) and returns the internal MotionInput.
 * `forced` comes from the composition id (MetricCounter / KineticTypography); DFMotion passes undefined.
 */
export const normalize = (raw: RawInput, forced?: Template): MotionInput => {
  // Remotion merges composition defaultProps (spec nested form) into every input, so an input that
  // declares `template` is the flat form and must win over the merged nested defaults.
  const flat = Boolean(raw.template) && !forced;
  const template: Template =
    forced ?? raw.template ?? (raw.metricCounter ? 'metric_counter' : raw.kineticTypography ? 'kinetic_typography' : 'metric_counter');
  const brand = {...SPEC_BRAND[template], ...(raw.brand ?? {})};

  if (!flat && template === 'metric_counter' && raw.metricCounter) {
    const m = raw.metricCounter;
    const unit = m.unit ?? '';
    return {
      ...raw,
      template,
      badge: raw.badge ?? m.badgeText,
      title: m.title,
      hero: {label: raw.hero?.label ?? '', value: m.targetNumber, unit},
      metrics: m.chartData.map((d) => ({label: d.label, value: d.value, unit, highlight: d.isHighlight})),
      callout: m.summaryText ?? raw.callout,
      brand,
    };
  }
  if (!flat && template === 'kinetic_typography' && raw.kineticTypography) {
    const k = raw.kineticTypography;
    return {
      ...raw,
      template,
      title: k.hookText,
      sentences: undefined, // wrapped from title at 12-16 chars
      keywords: k.highlightWords ?? raw.keywords,
      cards: k.steps.map((s) => ({step: s.stepNumber, title: s.title, body: s.description})),
      callout: k.ctaText,
      brand,
    };
  }
  return {...(raw as MotionInput), template, title: raw.title ?? '', brand};
};
