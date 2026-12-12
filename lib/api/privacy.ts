export enum PrivacyLevel {
  PUBLIC = 0,
  FOLLOWERS_ONLY = 1,
  INSTANCE_ONLY = 2,
  UNLISTED = 3,
  DIRECT_MESSAGE = 10,
  DRAFT = 30,
}

export const PRIVACY_LABELS = {
  [PrivacyLevel.PUBLIC]: 'Public',
  [PrivacyLevel.FOLLOWERS_ONLY]: 'Followers only',
  [PrivacyLevel.INSTANCE_ONLY]: 'Local only',
  [PrivacyLevel.UNLISTED]: 'Unlisted',
  [PrivacyLevel.DIRECT_MESSAGE]: 'Direct message',
  [PrivacyLevel.DRAFT]: 'Draft',
} as const
export const SMALL_PRIVACY_LABELS = {
  [PrivacyLevel.PUBLIC]: 'Public',
  [PrivacyLevel.FOLLOWERS_ONLY]: 'Followers',
  [PrivacyLevel.INSTANCE_ONLY]: 'Local',
  [PrivacyLevel.UNLISTED]: 'Unlisted',
  [PrivacyLevel.DIRECT_MESSAGE]: 'DM',
  [PrivacyLevel.DRAFT]: 'Draft',
} as const

export const PRIVACY_DESCRIPTIONS = {
  [PrivacyLevel.PUBLIC]: 'Visible to everyone',
  [PrivacyLevel.FOLLOWERS_ONLY]: 'Visible only to your followers',
  [PrivacyLevel.INSTANCE_ONLY]: 'Visible only to users on your local server',
  [PrivacyLevel.UNLISTED]:
    'Visible to everyone but does not appear in searches or public feeds',
  [PrivacyLevel.DIRECT_MESSAGE]: 'Visible to mentioned users only',
  [PrivacyLevel.DRAFT]: `Visible only to you, won't be sent to other places or notify anyone`,
}

// names for MaterialCommunityIcons
export const PRIVACY_ICONS = {
  [PrivacyLevel.PUBLIC]: 'earth',
  [PrivacyLevel.FOLLOWERS_ONLY]: 'account-multiple',
  [PrivacyLevel.INSTANCE_ONLY]: 'server',
  [PrivacyLevel.UNLISTED]: 'lock',
  [PrivacyLevel.DIRECT_MESSAGE]: 'email',
  [PrivacyLevel.DRAFT]: 'archive',
} as const

export const PRIVACY_ORDER = [
  PrivacyLevel.PUBLIC,
  PrivacyLevel.UNLISTED,
  PrivacyLevel.FOLLOWERS_ONLY,
  PrivacyLevel.INSTANCE_ONLY,
  PrivacyLevel.DIRECT_MESSAGE,
  PrivacyLevel.DRAFT,
]

/** returns true if a is less private than b */
export function isLessPrivateThan(a: PrivacyLevel, b: PrivacyLevel) {
  return PRIVACY_ORDER.indexOf(a) < PRIVACY_ORDER.indexOf(b)
}

/**
 * returns maxPrivacy when p is past it, p otherwise.
 * by default (replying) p can't be less private than maxPrivacy,
 * inverted (editing) p can't be more private than maxPrivacy
 */
export function clampPrivacy(
  p: PrivacyLevel,
  maxPrivacy?: PrivacyLevel,
  invert = false,
) {
  if (maxPrivacy === undefined) return p
  const pastMax = invert
    ? isLessPrivateThan(maxPrivacy, p)
    : isLessPrivateThan(p, maxPrivacy)
  return pastMax ? maxPrivacy : p
}
