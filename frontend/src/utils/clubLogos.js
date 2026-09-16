import sdcLogo from '../assets/clubs/sdc.png';
import gdgLogo from '../assets/clubs/gdg.png';
import awsLogo from '../assets/clubs/aws.jpg';
import tedxLogo from '../assets/clubs/tedx.png';
import nicLogo from '../assets/clubs/nic.png';
import raagaLogo from '../assets/clubs/raaga.png';
import dhwaniLogo from '../assets/clubs/dhwani.png';
import saahityaLogo from '../assets/clubs/saahitya.jpg';
import toastmastersLogo from '../assets/clubs/toastmasters.png';

export const CLUB_LOGOS = {
  'sdc@mvjce.edu.in': sdcLogo,
  'gdc@mvjce.edu.in': gdgLogo,
  'aws.club@mvjce.edu.in': awsLogo,
  'tedx@mvjce.edu.in': tedxLogo,
  'nic@mvjce.edu.in': nicLogo,
  'raagabhinaya@mvjce.edu.in': raagaLogo,
  'dhwani@mvjce.edu.in': dhwaniLogo,
  'saahitya@mvjce.edu.in': saahityaLogo,
  'toastmasters@mvjce.edu.in': toastmastersLogo,
};

const PATH_MAP = {
  '/clubs/sdc.png': sdcLogo,
  '/clubs/gdg.png': gdgLogo,
  '/clubs/aws.jpg': awsLogo,
  '/clubs/tedx.png': tedxLogo,
  '/clubs/nic.png': nicLogo,
  '/clubs/raaga.png': raagaLogo,
  '/clubs/dhwani.png': dhwaniLogo,
  '/clubs/saahitya.jpg': saahityaLogo,
  '/clubs/toastmasters.png': toastmastersLogo,
};

export const getClubLogo = (clubOrIdentifier) => {
  if (!clubOrIdentifier) return sdcLogo;

  // If a string was passed (email, name, or path)
  if (typeof clubOrIdentifier === 'string') {
    const raw = clubOrIdentifier.trim();
    if (CLUB_LOGOS[raw.toLowerCase()]) return CLUB_LOGOS[raw.toLowerCase()];
    if (PATH_MAP[raw]) return PATH_MAP[raw];
    const lower = raw.toLowerCase();
    if (lower.includes('software') || lower.includes('sdc')) return sdcLogo;
    if (lower.includes('google') || lower.includes('gdc') || lower.includes('gdg')) return gdgLogo;
    if (lower.includes('aws') || lower.includes('builder')) return awsLogo;
    if (lower.includes('tedx') || lower.includes('ted')) return tedxLogo;
    if (lower.includes('nic') || lower.includes('robotics')) return nicLogo;
    if (lower.includes('raaga') || lower.includes('theatre') || lower.includes('drama')) return raagaLogo;
    if (lower.includes('dhwani') || lower.includes('music')) return dhwaniLogo;
    if (lower.includes('saahitya') || lower.includes('sahitya') || lower.includes('literary')) return saahityaLogo;
    if (lower.includes('toastmaster')) return toastmastersLogo;
    if (raw.startsWith('http') || raw.startsWith('data:')) return raw;
    return sdcLogo;
  }

  // If a Club, User, or Event object was passed
  const club = clubOrIdentifier;

  // 1. By email
  const email = (club.email || club.owner_email || (club.owner && club.owner.email) || '').toLowerCase();
  if (email && CLUB_LOGOS[email]) {
    return CLUB_LOGOS[email];
  }

  // 2. By logo_url path if it matches known club paths
  if (club.logo_url && PATH_MAP[club.logo_url]) {
    return PATH_MAP[club.logo_url];
  }
  if (club.profile_image && PATH_MAP[club.profile_image]) {
    return PATH_MAP[club.profile_image];
  }

  // 3. Fallback check by name or title
  const name = (club.name || club.title || '').toLowerCase();
  if (name.includes('software') || name.includes('sdc')) return sdcLogo;
  if (name.includes('google') || name.includes('gdc') || name.includes('gdg')) return gdgLogo;
  if (name.includes('aws') || name.includes('builder')) return awsLogo;
  if (name.includes('tedx') || name.includes('ted')) return tedxLogo;
  if (name.includes('nic') || name.includes('robotics')) return nicLogo;
  if (name.includes('raaga') || name.includes('theatre') || name.includes('drama')) return raagaLogo;
  if (name.includes('dhwani') || name.includes('music')) return dhwaniLogo;
  if (name.includes('saahitya') || name.includes('sahitya') || name.includes('literary')) return saahityaLogo;
  if (name.includes('toastmaster')) return toastmastersLogo;

  // 4. Valid external image URL (excluding Windows local paths or defaults)
  const candidateUrl = club.logo_url || club.profile_image;
  if (candidateUrl && !candidateUrl.startsWith('C:') && !candidateUrl.includes('unsplash.com')) {
    return candidateUrl;
  }

  return sdcLogo;
};

export const handleClubLogoError = (e, fallback = sdcLogo) => {
  if (e && e.currentTarget && e.currentTarget.src !== fallback) {
    e.currentTarget.onerror = null;
    e.currentTarget.src = fallback;
  }
};

