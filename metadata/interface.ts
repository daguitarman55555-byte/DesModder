export default interface Metadata {
  version: 2;
  expressions: Record<string, Expression | undefined>;
}

export interface Expression {
  pinned?: boolean;
  errorHidden?: boolean;
  glesmos?: boolean;
  glesmosLinesConfirmed?: boolean;
  /**
   * ODE Fields: what this row changed from the plugin's settings (the
   * pencil). Checked when read, by validRowSettings in
   * src/plugins/ode-fields/row-settings.ts, since a shared note can hold
   * anything.
   */
  odeFields?: Record<string, unknown>;
}
