export function discoveryVisibilityFilter(viewer) {
  return {
    'profilePrivacy.showInSwipe': { $ne: false },
    'profilePrivacy.incognito': { $ne: true },
    isBanned: { $ne: true },
    isShadowBanned: { $ne: true },
    ...(!(viewer?.isVerified && viewer?.phoneVerified)
      ? { 'profilePrivacy.whoCanSeeMe': { $ne: 'verified' } }
      : {})
  };
}

export function isProfileDiscoverable(profile, viewer) {
  const privacy = profile?.profilePrivacy;
  return Boolean(profile) && !profile.isBanned && !profile.isShadowBanned && !profile.isDeactivated && !profile.isDeleted &&
    privacy?.showInSwipe !== false && privacy?.incognito !== true &&
    (privacy?.whoCanSeeMe !== 'verified' || Boolean(viewer?.isVerified && viewer?.phoneVerified));
}
