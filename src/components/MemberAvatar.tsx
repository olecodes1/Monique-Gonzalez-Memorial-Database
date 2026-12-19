import { initials } from '../lib/format';

interface MemberAvatarProps {
  photo?: string | null;
  name: string;
  surname: string;
  size?: number;
}

export default function MemberAvatar({ photo, name, surname, size = 32 }: MemberAvatarProps) {
  const style = { width: size, height: size, flexShrink: 0 } as const;
  if (photo) {
    return <img src={photo} alt="" className="rounded-circle" style={{ ...style, objectFit: 'cover' }} />;
  }
  return (
    <div
      className="rounded-circle bg-secondary text-white d-flex align-items-center justify-content-center"
      style={{ ...style, fontSize: Math.max(10, Math.round(size * 0.38)) }}
      aria-hidden="true"
    >
      {initials(name, surname)}
    </div>
  );
}
