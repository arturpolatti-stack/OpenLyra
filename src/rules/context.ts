import type { Copy } from '../copy'

/** What a rule needs besides the events: the wording catalog for its flags. */
export interface RuleContext {
  copy: Copy
}
