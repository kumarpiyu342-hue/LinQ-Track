export const BUTTON_SPRING = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 32,
  mass: 0.7,
};

export const TAB_SPRING = {
  type: 'spring' as const,
  stiffness: 500,
  damping: 36,
};

export const ROW_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.8,
};

export const PANEL_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
  mass: 0.85,
};

export const buttonMotion = {
  whileHover: { y: -1, scale: 1.015 },
  whileTap: { scale: 0.97 },
  transition: BUTTON_SPRING,
};

export const subtleButtonMotion = {
  whileHover: { scale: 1.015 },
  whileTap: { scale: 0.975 },
  transition: BUTTON_SPRING,
};

export const iconButtonMotion = {
  whileHover: { scale: 1.1 },
  whileTap: { scale: 0.9 },
  transition: BUTTON_SPRING,
};
