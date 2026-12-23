import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { useAppointments, usePrescriptions, useLabRecords, useNotifications } from '@/api/hooks';
import { useUIStore } from '@/stores/uiStore';
import { useAppointmentStore } from '@/stores/appointmentStore';
import type {
  Appointment,
  Prescription,
  LabRecord,
  Notification,
  ContactSubmission,
  EmergencyDispatch,
  VisitType,
} from '@/types/healthcare';
import { generateReference } from '@/utils/helpers';

interface ClinicContextValue {
  appointments: Appointment[];
  prescriptions: Prescription[];
  labRecords: LabRecord[];
  notifications: Notification[];
  contactMessages: ContactSubmission[];
  favoriteDoctorIds: string[];
  activeDispatch: EmergencyDispatch | null;
  unreadCount: number;
  isLoading: boolean;
  bookAppointment: (input: {
    patientName: string;
    patientEmail: string;
    patientPhone: string;
    serviceSlug: string;
    serviceTitle: string;
    doctorId: string;
    doctorName: string;
    doctorSpecialty: string;
    visitType: VisitType;
    date: string;
    timeSlot: string;
    notes: string;
    fee: number;
    location: string;
  }) => Promise<Appointment>;
  cancelAppointment: (id: string) => Promise<void>;
  rescheduleAppointment: (id: string, date: string, timeSlot: string) => Promise<void>;
  requestRefill: (prescriptionId: string) => Promise<void>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  submitContactForm: (input: {
    name: string;
    email: string;
    phone: string;
    topic: string;
    message: string;
  }) => Promise<ContactSubmission>;
  toggleFavoriteDoctor: (doctorId: string) => void;
  triggerEmergencyDispatch: (input: {
    severity: EmergencyDispatch['severity'];
    symptoms: string[];
    patientName: string;
    phone: string;
    address: string;
  }) => EmergencyDispatch;
  advanceDispatchStage: (stage: EmergencyDispatch['stage'], etaMinutes: number) => void;
  clearDispatch: () => void;
  refetch: () => void;
}

const ClinicContext = createContext<ClinicContextValue | undefined>(undefined);

const STORAGE_KEYS = {
  favorites: 'vitalcare_fav_doctors',
  dispatch: 'vitalcare_active_dispatch',
  contacts: 'vitalcare_contacts',
};

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function ClinicProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { addNotification, notifications: uiNotifications, markNotificationRead, markAllNotificationsRead } = useUIStore();
  const { appointments: localAppointments, setAppointments, addAppointment, updateAppointment, removeAppointment } = useAppointmentStore();

  const { data: apiAppointments, isLoading: appointmentsLoading, refetch: refetchAppointments } = useAppointments();
  const { data: apiPrescriptions, isLoading: prescriptionsLoading, refetch: refetchPrescriptions } = usePrescriptions();
  const { data: apiLabRecords, isLoading: labRecordsLoading, refetch: refetchLabRecords } = useLabRecords();
  const { data: apiNotifications, isLoading: notificationsLoading, refetch: refetchNotifications } = useNotifications();

  const [prescriptions, setPrescriptions] = useState<Prescription[]>(apiPrescriptions || []);
  const [labRecords, setLabRecords] = useState<LabRecord[]>(apiLabRecords || []);
  const [contactMessages, setContactMessages] = useState<ContactSubmission[]>(() =>
    loadJSON(STORAGE_KEYS.contacts, [])
  );
  const [favoriteDoctorIds, setFavoriteDoctorIds] = useState<string[]>(() =>
    loadJSON(STORAGE_KEYS.favorites, ['doc-elena'])
  );
  const [activeDispatch, setActiveDispatch] = useState<EmergencyDispatch | null>(() =>
    loadJSON(STORAGE_KEYS.dispatch, null)
  );

  useEffect(() => {
    if (apiAppointments) setAppointments(apiAppointments);
  }, [apiAppointments, setAppointments]);

  useEffect(() => {
    if (apiPrescriptions) setPrescriptions(apiPrescriptions);
  }, [apiPrescriptions]);

  useEffect(() => {
    if (apiLabRecords) setLabRecords(apiLabRecords);
  }, [apiLabRecords]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.contacts, JSON.stringify(contactMessages));
  }, [contactMessages]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.favorites, JSON.stringify(favoriteDoctorIds));
  }, [favoriteDoctorIds]);

  useEffect(() => {
    if (activeDispatch) localStorage.setItem(STORAGE_KEYS.dispatch, JSON.stringify(activeDispatch));
    else localStorage.removeItem(STORAGE_KEYS.dispatch);
  }, [activeDispatch]);

  const bookAppointment = async (input: ClinicContextValue['bookAppointment'] extends (input: infer I) => any ? I : never): Promise<Appointment> => {
    const newApt: Appointment = {
      ...input,
      id: `apt-${Date.now()}`,
      reference: generateReference('VC'),
      status: 'scheduled',
      createdAt: new Date().toISOString(),
      patientId: user?.id || 'patient-1',
    };

    addAppointment(newApt);
    addNotification({
      title: `Appointment confirmed (${newApt.reference})`,
      message: `${newApt.serviceTitle} with ${newApt.doctorName} on ${newApt.date} at ${newApt.timeSlot}.`,
      type: 'success',
      link: '/portal',
    });

    return newApt;
  };

  const cancelAppointment = async (id: string): Promise<void> => {
    updateAppointment(id, { status: 'cancelled' });
    const target = localAppointments.find((a) => a.id === id);
    if (target) {
      addNotification({
        title: `Appointment cancelled (${target.reference})`,
        message: `Your visit with ${target.doctorName} on ${target.date} has been cancelled.`,
        type: 'warning',
        link: '/portal',
      });
    }
  };

  const rescheduleAppointment = async (id: string, date: string, timeSlot: string): Promise<void> => {
    updateAppointment(id, { date, timeSlot, status: 'scheduled' });
    const target = localAppointments.find((a) => a.id === id);
    if (target) {
      addNotification({
        title: `Appointment rescheduled (${target.reference})`,
        message: `Moved ${target.doctorName} to ${date} at ${timeSlot}.`,
        type: 'info',
        link: '/portal',
      });
    }
  };

  const requestRefill = async (prescriptionId: string): Promise<void> => {
    setPrescriptions((prev) =>
      prev.map((rx) =>
        rx.id === prescriptionId && rx.refillsLeft > 0
          ? { ...rx, status: 'refill-requested', refillsLeft: rx.refillsLeft - 1 }
          : rx
      )
    );
    const target = prescriptions.find((r) => r.id === prescriptionId);
    if (target) {
      addNotification({
        title: `Refill requested: ${target.medication}`,
        message: 'Sent to pharmacy partner. Expected ready in 2–4 business hours.',
        type: 'success',
        link: '/portal',
      });
    }
  };

  const submitContactForm = async (input: ClinicContextValue['submitContactForm'] extends (input: infer I) => any ? I : never): Promise<ContactSubmission> => {
    const ticket: ContactSubmission = {
      ...input,
      id: `msg-${Date.now()}`,
      ticketId: generateReference('SUP'),
      createdAt: new Date().toISOString(),
      status: 'received',
    };
    setContactMessages((prev) => [ticket, ...prev]);
    addNotification({
      title: `Support ticket created (${ticket.ticketId})`,
      message: `Thanks for reaching out about "${ticket.topic}". Our care team responds within 2 hours.`,
      type: 'info',
      link: '/contact',
    });
    return ticket;
  };

  const toggleFavoriteDoctor = (doctorId: string) => {
    setFavoriteDoctorIds((prev) =>
      prev.includes(doctorId) ? prev.filter((id) => id !== doctorId) : [...prev, doctorId]
    );
  };

  const triggerEmergencyDispatch = (input: ClinicContextValue['triggerEmergencyDispatch'] extends (input: infer I) => any ? I : never): EmergencyDispatch => {
    const dispatch: EmergencyDispatch = {
      ...input,
      id: `ems-${Date.now()}`,
      reference: generateReference('ER'),
      stage: 'requested',
      etaMinutes: input.severity === 'critical' ? 6 : input.severity === 'urgent' ? 9 : 14,
      unitNumber: `Medic-${Math.floor(10 + Math.random() * 89)}`,
      createdAt: new Date().toISOString(),
    };
    setActiveDispatch(dispatch);
    addNotification({
      title: `Emergency dispatch initiated (${dispatch.reference})`,
      message: `Unit ${dispatch.unitNumber} assigned • Estimated arrival: ${dispatch.etaMinutes} min.`,
      type: 'urgent',
      link: '/services/emergency-care',
    });
    return dispatch;
  };

  const advanceDispatchStage = (stage: EmergencyDispatch['stage'], etaMinutes: number) => {
    setActiveDispatch((prev) => (prev ? { ...prev, stage, etaMinutes } : null));
  };

  const clearDispatch = () => setActiveDispatch(null);

  const refetch = () => {
    refetchAppointments();
    refetchPrescriptions();
    refetchLabRecords();
    refetchNotifications();
  };

  const allNotifications = [...uiNotifications, ...(apiNotifications || [])];
  const unreadCount = allNotifications.filter((n) => !n.read).length;
  const isLoading = appointmentsLoading || prescriptionsLoading || labRecordsLoading || notificationsLoading;

  return (
    <ClinicContext.Provider
      value={{
        appointments: localAppointments,
        prescriptions,
        labRecords,
        notifications: allNotifications,
        contactMessages,
        favoriteDoctorIds,
        activeDispatch,
        unreadCount,
        isLoading,
        bookAppointment,
        cancelAppointment,
        rescheduleAppointment,
        requestRefill,
        markNotificationRead,
        markAllNotificationsRead,
        submitContactForm,
        toggleFavoriteDoctor,
        triggerEmergencyDispatch,
        advanceDispatchStage,
        clearDispatch,
        refetch,
      }}
    >
      {children}
    </ClinicContext.Provider>
  );
}

export function useClinic(): ClinicContextValue {
  const ctx = useContext(ClinicContext);
  if (!ctx) throw new Error('useClinic must be used inside ClinicProvider');
  return ctx;
}