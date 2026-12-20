const ProfessionalProfile = require("../../models/professionalProfile.model");

const NETWORK_PROFILE_FIELDS = {
  _id: 0,
  user: 1,
  headline: 1,
  profileImageUrl: 1,
  location: 1,
  skills: 1,
  openToWork: 1,
  "experience.designation": 1,
  "experience.companyName": 1,
  "experience.isCurrentlyWorking": 1,
  "experience.startDate": 1,
};

const formatNetworkProfile = (profile) => {
  if (!profile) {
    return null;
  }

  const currentExperience = (profile.experience || [])
    .filter((item) => item.isCurrentlyWorking)
    .sort((a, b) => new Date(b.startDate) - new Date(a.startDate))[0];

  return {
    headline: profile.headline,
    profileImageUrl: profile.profileImageUrl || "",
    location: profile.location,
    skills: profile.skills || [],
    openToWork: profile.openToWork || false,
    currentExperience: currentExperience
      ? {
          designation: currentExperience.designation,
          companyName: currentExperience.companyName,
        }
      : null,
  };
};

const getNetworkProfiles = async (userIds = []) => {
  const validUserIds = [...new Set(userIds.filter(Boolean).map(String))];

  if (!validUserIds.length) {
    return new Map();
  }

  const profiles = await ProfessionalProfile.find({
    user: { $in: validUserIds },
    isPublic: true,
  })
    .select(NETWORK_PROFILE_FIELDS)
    .lean();

  return new Map(
    profiles.map((profile) => [
      String(profile.user),
      formatNetworkProfile(profile),
    ]),
  );
};

const attachNetworkProfile = (user, profileMap) => {
  if (!user) {
    return null;
  }

  return {
    ...user,
    profile: profileMap.get(String(user._id)) || null,
  };
};

module.exports = {
  NETWORK_PROFILE_FIELDS,
  formatNetworkProfile,
  getNetworkProfiles,
  attachNetworkProfile,
};
