import { Modal } from './Modal';

export function VideoModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title="Welcome to VitalCare Clinic"
      subtitle="Your trusted partner in modern, connected health and wellness."
      maxWidth="3xl"
    >
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-inner dark:border-slate-800">
        <video
          src="/assets/welcome.mp4"
          controls
          autoPlay
          playsInline
          className="aspect-video w-full object-cover"
        />
      </div>
      <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
        This clinic welcome intro is served locally from your project assets with zero external tracking.
      </p>
    </Modal>
  );
}
