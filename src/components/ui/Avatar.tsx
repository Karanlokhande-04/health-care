import { cn } from '@/utils/helpers';

export interface AvatarProps {
  src?: string | null;
  alt?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  shape?: 'circle' | 'square';
  status?: 'online' | 'offline' | 'busy' | 'away';
  statusPosition?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  className?: string;
  onClick?: () => void;
}

const sizes = {
  xs: 'h-6 w-6 text-xs',
  sm: 'h-8 w-8 text-sm',
  md: 'h-10 w-10 text-base',
  lg: 'h-12 w-12 text-lg',
  xl: 'h-16 w-16 text-xl',
  '2xl': 'h-24 w-24 text-2xl',
};

const statusSizes = {
  xs: 'h-1.5 w-1.5',
  sm: 'h-2 w-2',
  md: 'h-2.5 w-2.5',
  lg: 'h-3 w-3',
  xl: 'h-4 w-4',
  '2xl': 'h-5 w-5',
};

const statusColors = {
  online: 'bg-emerald-500',
  offline: 'bg-wellness-400',
  busy: 'bg-red-500',
  away: 'bg-amber-500',
};

const statusPositions = {
  'bottom-right': 'bottom-0 right-0',
  'bottom-left': 'bottom-0 left-0',
  'top-right': 'top-0 right-0',
  'top-left': 'top-0 left-0',
};

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function getColorFromName(name: string): string {
  const colors = [
    'bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-emerald-500',
    'bg-teal-500', 'bg-cyan-500', 'bg-sky-500', 'bg-blue-500',
    'bg-indigo-500', 'bg-violet-500', 'bg-purple-500', 'bg-fuchsia-500',
    'bg-pink-500', 'bg-rose-500',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

export function Avatar({
  src,
  alt,
  name,
  size = 'md',
  shape = 'circle',
  status,
  statusPosition = 'bottom-right',
  className,
  onClick,
}: AvatarProps) {
  const hasImage = Boolean(src);
  const initials = name ? getInitials(name) : '?';
  const bgColor = name ? getColorFromName(name) : 'bg-wellness-400';

  const shapeClasses = shape === 'circle' ? 'rounded-full' : 'rounded-xl';

  return (
    <div
      className={cn('relative inline-flex shrink-0', className)}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); }} : undefined}
    >
      <div
        className={cn(
          'overflow-hidden bg-wellness-100 dark:bg-wellness-800 flex items-center justify-center',
          sizes[size],
          shapeClasses,
          'ring-2 ring-white dark:ring-wellness-900'
        )}
        aria-label={alt || name || 'User avatar'}
      >
        {hasImage ? (
          <img
            src={src!}
            alt={alt || name || ''}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <span className={cn('font-medium text-white', bgColor)} aria-hidden="true">
            {initials}
          </span>
        )}
      </div>
      {status && (
        <span
          className={cn(
            'absolute border-2 border-white dark:border-wellness-900 rounded-full',
            statusSizes[size],
            statusColors[status],
            statusPositions[statusPosition]
          )}
          aria-label={`Status: ${status}`}
        />
      )}
    </div>
  );
}

export interface AvatarGroupProps {
  avatars: Array<AvatarProps & { id: string }>;
  max?: number;
  size?: AvatarProps['size'];
  className?: string;
}

export function AvatarGroup({ avatars, max = 5, size = 'md', className }: AvatarGroupProps) {
  const visible = avatars.slice(0, max);
  const remaining = avatars.length - max;

  return (
    <div className={cn('flex -space-x-2', className)} aria-label={`${avatars.length} users`}>
      {visible.map((avatar) => (
        <Avatar key={avatar.id} {...avatar} size={size} className="ring-2 ring-white dark:ring-wellness-900" />
      ))}
      {remaining > 0 && (
        <div
          className={cn(
            'flex items-center justify-center bg-wellness-100 dark:bg-wellness-800 text-wellness-600 dark:text-wellness-400 font-medium border-2 border-white dark:border-wellness-900',
            sizes[size],
            'rounded-full'
          )}
          aria-label={`${remaining} more users`}
        >
          +{remaining}
        </div>
      )}
    </div>
  );
}