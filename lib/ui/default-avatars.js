// The built-in profile pictures, drawn as inline SVG (shared by the app and profile pages).
export const defaultAvatarOptions = [
  { id: 'male-1', label: 'Blonde man avatar', bg: '#dceeff', hair: '#d6a63a', shirt: '#315a7c', skin: '#f1c9a7', variant: 'short' },
  { id: 'male-2', label: 'Dark-haired man avatar', bg: '#edf2f7', hair: '#1f2933', shirt: '#52606d', skin: '#c88f65', variant: 'beard' },
  { id: 'male-3', label: 'Dark-skinned man avatar', bg: '#e8f4ec', hair: '#15191d', shirt: '#2f6f5f', skin: '#5f3927', variant: 'curly' },
  { id: 'male-4', label: 'Bald man avatar', bg: '#f3eaff', hair: '#513626', shirt: '#634f8f', skin: '#d8a77d', variant: 'bald' },
  { id: 'female-1', label: 'Blonde woman avatar', bg: '#ffe8f0', hair: '#d8a53a', shirt: '#b24770', skin: '#f0bf9a', variant: 'long' },
  { id: 'female-2', label: 'Brunette woman avatar', bg: '#fff3d8', hair: '#5b351f', shirt: '#b26b3f', skin: '#edc4a5', variant: 'glasses' },
  { id: 'female-3', label: 'Dark-skinned woman avatar', bg: '#e7f7ff', hair: '#18151d', shirt: '#357a96', skin: '#6a402c', variant: 'afro' },
  { id: 'female-4', label: 'Short-haired woman avatar', bg: '#edf7ee', hair: '#2b3a2f', shirt: '#668f5b', skin: '#b98261', variant: 'bob' },
];

export function buildDefaultAvatarSvg(avatar, large = false) {
  const size = large ? 88 : 38;
  const hairParts = {
    short: `<path d="M25 36c1-15 12-23 27-20 9 2 15 9 14 22-11-9-27-9-41-2z" fill="${avatar.hair}" />`,
    curly: `<circle cx="29" cy="31" r="8" fill="${avatar.hair}" /><circle cx="39" cy="23" r="9" fill="${avatar.hair}" /><circle cx="51" cy="24" r="9" fill="${avatar.hair}" /><circle cx="60" cy="34" r="8" fill="${avatar.hair}" /><circle cx="27" cy="41" r="6" fill="${avatar.hair}" /><circle cx="62" cy="43" r="6" fill="${avatar.hair}" />`,
    bald: `<path d="M30 28c5-9 23-9 28 0" fill="none" stroke="#b9835d" stroke-width="2" stroke-linecap="round" opacity=".55" />`,
    beard: `<path d="M25 35c2-15 13-22 28-18 8 2 13 9 12 20-10-8-25-9-40-2z" fill="${avatar.hair}" /><path d="M29 44c5 17 26 17 31 0 0 15-6 25-16 25S28 59 29 44z" fill="${avatar.hair}" />`,
    long: `<path d="M22 45c0-22 9-32 22-32s22 10 22 32c0 13-7 23-22 23S22 58 22 45z" fill="${avatar.hair}" /><path d="M28 35c5-17 27-17 33 0-11-8-22-8-33 0z" fill="${avatar.hair}" />`,
    afro: `<circle cx="25" cy="36" r="9" fill="${avatar.hair}" /><circle cx="31" cy="25" r="10" fill="${avatar.hair}" /><circle cx="44" cy="20" r="11" fill="${avatar.hair}" /><circle cx="57" cy="25" r="10" fill="${avatar.hair}" /><circle cx="63" cy="36" r="9" fill="${avatar.hair}" /><circle cx="44" cy="35" r="18" fill="${avatar.hair}" />`,
    bob: `<path d="M24 40c0-17 8-27 20-27s20 10 20 27c0 9-3 17-8 22-6-5-18-5-24 0-5-5-8-13-8-22z" fill="${avatar.hair}" /><path d="M29 35c5-13 25-13 30 0-10-5-20-5-30 0z" fill="${avatar.hair}" />`,
    hijab: `<path d="M22 82c0-12 2-27 7-42 3-12 11-20 15-20s12 8 15 20c5 15 7 30 7 42H22z" fill="${avatar.hair}" /><path d="M31 36c4-11 22-11 26 0-7-4-19-4-26 0z" fill="${avatar.bg}" opacity=".55" />`,
    glasses: `<path d="M22 46c0-20 9-31 22-31s22 11 22 31c0 10-4 18-8 22-8-7-20-7-28 0-4-4-8-12-8-22z" fill="${avatar.hair}" /><path d="M28 35c5-16 27-16 32 0-10-7-22-7-32 0z" fill="${avatar.hair}" />`,
  };
  const accessory = avatar.variant === 'glasses'
    ? '<circle cx="37" cy="39" r="6" fill="none" stroke="#1d2730" stroke-width="2" /><circle cx="51" cy="39" r="6" fill="none" stroke="#1d2730" stroke-width="2" /><path d="M43 39h2" stroke="#1d2730" stroke-width="2" stroke-linecap="round" />'
    : '';
  return `
    <svg viewBox="0 0 88 88" width="${size}" height="${size}" role="img" aria-label="${avatar.label}" xmlns="http://www.w3.org/2000/svg">
      <rect width="88" height="88" rx="44" fill="${avatar.bg}" />
      ${hairParts[avatar.variant] || hairParts.short}
      <circle cx="44" cy="37" r="16" fill="${avatar.skin}" />
      ${avatar.variant === 'hijab' ? `<path d="M28 40c2-11 9-18 16-18s14 7 16 18c-9-5-23-5-32 0z" fill="${avatar.hair}" />` : ''}
      <path d="M19 82c3-19 14-29 25-29s22 10 25 29H19z" fill="${avatar.shirt}" />
      <circle cx="38" cy="39" r="2" fill="#1d2730" />
      <circle cx="50" cy="39" r="2" fill="#1d2730" />
      ${accessory}
      <path d="M38 46c4 4 9 4 13 0" fill="none" stroke="#7a4a32" stroke-width="2" stroke-linecap="round" />
    </svg>
  `;
}
