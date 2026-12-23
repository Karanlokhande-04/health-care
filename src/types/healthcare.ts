export type VisitType = 'in-person' | 'video';
export type AppointmentStatus = 'scheduled' | 'confirmed' | 'completed' | 'cancelled' | 'no-show' | 'rescheduled';
export type ServiceCategory = 'Primary Care' | 'Urgent & Emergency' | 'Mental Health' | 'Specialty' | 'Diagnostics' | 'Preventive';
export type PrescriptionStatus = 'active' | 'refill-requested' | 'completed' | 'expired' | 'cancelled';
export type LabStatus = 'normal' | 'abnormal' | 'critical' | 'pending' | 'cancelled';
export type NotificationType = 'info' | 'success' | 'warning' | 'error' | 'urgent';
export type EmergencySeverity = 'critical' | 'urgent' | 'moderate';
export type EmergencyStage = 'requested' | 'dispatched' | 'en-route' | 'arrived' | 'completed' | 'cancelled';
export type ContactStatus = 'open' | 'in-progress' | 'resolved' | 'closed';
export type UserRole = 'patient' | 'doctor' | 'nurse' | 'admin' | 'receptionist';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded' | 'partial';

export interface CareStep {
  title: string;
  description: string;
  duration: string;
  order: number;
}

export interface FAQItem {
  id: string;
  question: string;
  answer: string;
  category?: string;
}

export interface HealthcareService {
  id: string;
  slug: string;
  title: string;
  shortTitle: string;
  category: ServiceCategory;
  tagline: string;
  description: string;
  icon: string;
  accent: 'teal' | 'rose' | 'indigo' | 'amber' | 'sky' | 'emerald' | 'purple' | 'orange';
  price: number;
  duration: string;
  availability: string;
  rating: number;
  reviewCount: number;
  featured?: boolean;
  included: string[];
  preparation: string[];
  steps: CareStep[];
  faqs: FAQItem[];
  requirements?: string[];
  contraindications?: string[];
  relatedServices?: string[];
  metadata?: Record<string, unknown>;
}

export interface Doctor {
  id: string;
  name: string;
  title: string;
  specialty: string;
  serviceSlugs: string[];
  department: string;
  experienceYears: number;
  rating: number;
  reviewCount: number;
  languages: string[];
  education: string;
  hospital: string;
  bio: string;
  consultationFee: number;
  availableToday: boolean;
  nextSlot: string;
  supportsVideo: boolean;
  supportsInPerson: boolean;
  initials: string;
  avatarGradient: string;
  credentials: string[];
  timeSlots: string[];
  schedule: WeeklySchedule[];
  acceptingNewPatients: boolean;
  insuranceAccepted: string[];
}

export interface WeeklySchedule {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  locationId: string;
  visitTypes: VisitType[];
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  bloodGroup: string;
  address: string;
  emergencyContact: string;
  emergencyPhone: string;
  insuranceProvider: string;
  insuranceId: string;
  insuranceGroup?: string;
  allergies: string[];
  medications: string[];
  conditions: string[];
  avatarInitials: string;
  avatarUrl?: string;
  joinedAt: string;
  lastLoginAt?: string;
  role: UserRole;
  preferences: UserPreferences;
  consentRecords: ConsentRecord[];
}

export interface UserPreferences {
  language: string;
  timezone: string;
  notifications: NotificationPreferences;
  theme: 'light' | 'dark' | 'system';
  communication: CommunicationPreferences;
  privacy: PrivacyPreferences;
}

export interface NotificationPreferences {
  email: boolean;
  sms: boolean;
  push: boolean;
  appointmentReminders: boolean;
  labResults: boolean;
  prescriptionRefills: boolean;
  marketing: boolean;
}

export interface CommunicationPreferences {
  preferredMethod: 'email' | 'sms' | 'phone' | 'portal';
  allowVoicemail: boolean;
  allowTextMessages: boolean;
}

export interface PrivacyPreferences {
  shareDataForResearch: boolean;
  allowMarketing: boolean;
  dataRetentionYears: number;
}

export interface ConsentRecord {
  id: string;
  type: 'treatment' | 'privacy' | 'marketing' | 'research' | 'telehealth';
  version: string;
  acceptedAt: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface Appointment {
  id: string;
  reference: string;
  patientId: string;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  serviceSlug: string;
  serviceTitle: string;
  doctorId: string;
  doctorName: string;
  doctorSpecialty: string;
  visitType: VisitType;
  scheduledAt: string;
  durationMinutes: number;
  status: AppointmentStatus;
  notes: string;
  fee: number;
  insuranceApplied?: boolean;
  copayAmount?: number;
  locationId: string;
  locationName: string;
  room?: string;
  createdAt: string;
  updatedAt: string;
  confirmedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  remindersSent: AppointmentReminder[];
  videoJoinUrl?: string;
  checkInStatus?: 'pending' | 'checked-in' | 'in-progress' | 'completed';
  vitalsRecorded?: boolean;
}

export interface AppointmentReminder {
  type: 'email' | 'sms' | 'push';
  sentAt: string;
  status: 'sent' | 'failed' | 'delivered';
}

export interface Prescription {
  id: string;
  patientId: string;
  medication: string;
  dosage: string;
  frequency: string;
  quantity: number;
  refillsAuthorized: number;
  refillsUsed: number;
  prescribedBy: string;
  prescribedById: string;
  prescribedAt: string;
  issuedDate: string;
  expiresAt: string;
  status: PrescriptionStatus;
  instructions: string;
  pharmacyId?: string;
  pharmacyName?: string;
  ndcCode?: string;
  icd10Codes?: string[];
  priorAuthRequired: boolean;
  priorAuthStatus?: 'pending' | 'approved' | 'denied';
  refillRequests: RefillRequest[];
}

export interface RefillRequest {
  id: string;
  requestedAt: string;
  status: 'pending' | 'approved' | 'denied' | 'ready';
  pharmacyId?: string;
  notes?: string;
}

export interface LabRecord {
  id: string;
  patientId: string;
  title: string;
  category: string;
  panelName?: string;
  orderedBy: string;
  orderedById: string;
  orderedAt: string;
  collectedAt?: string;
  resultedAt?: string;
  status: LabStatus;
  summary: string;
  metrics: LabMetric[];
  notes?: string;
  pdfUrl?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface LabMetric {
  id: string;
  label: string;
  value: string | number;
  unit: string;
  referenceRange: string;
  flag: 'normal' | 'high' | 'low' | 'critical' | 'abnormal';
  trend?: 'up' | 'down' | 'stable';
  previousValue?: string | number;
  previousDate?: string;
  criticalLow?: number;
  criticalHigh?: number;
}

export interface VitalPoint {
  date: string;
  systolic: number;
  diastolic: number;
  heartRate: number;
  sleepHours: number;
  wellnessScore: number;
  weight?: number;
  height?: number;
  bmi?: number;
  temperature?: number;
  spo2?: number;
  respiratoryRate?: number;
}

export interface ClinicLocation {
  id: string;
  name: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  phone: string;
  emergencyPhone: string;
  email: string;
  hours: Record<string, { open: string; close: string; closed?: boolean }>;
  waitMinutes: number;
  mapEmbedUrl: string;
  latitude?: number;
  longitude?: number;
  services: string[];
  amenities: string[];
  accessibility: AccessibilityInfo;
  parking: ParkingInfo;
  publicTransport: PublicTransportInfo;
}

export interface AccessibilityInfo {
  wheelchairAccessible: boolean;
  accessibleParking: boolean;
  accessibleRestrooms: boolean;
  hearingLoop: boolean;
  brailleSignage: boolean;
  interpreterServices: boolean;
}

export interface ParkingInfo {
  available: boolean;
  free: boolean;
  valetAvailable: boolean;
  evCharging: boolean;
  spacesTotal: number;
  spacesAccessible: number;
}

export interface PublicTransportInfo {
  busRoutes: string[];
  trainLines: string[];
  walkingDistanceMinutes: number;
}

export interface ContactSubmission {
  id: string;
  ticketId: string;
  patientId?: string;
  name: string;
  email: string;
  phone: string;
  topic: string;
  category: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  message: string;
  status: ContactStatus;
  assignedTo?: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  resolution?: string;
  attachments: Attachment[];
  responses: ContactResponse[];
  tags: string[];
}

export interface Attachment {
  id: string;
  filename: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface ContactResponse {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  message: string;
  createdAt: string;
  internal: boolean;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  read: boolean;
  readAt?: string;
  link?: string;
  actionUrl?: string;
  actionLabel?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  expiresAt?: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
}

export interface EmergencyDispatch {
  id: string;
  reference: string;
  patientId?: string;
  patientName: string;
  phone: string;
  address: string;
  latitude?: number;
  longitude?: number;
  severity: EmergencySeverity;
  symptoms: string[];
  stage: EmergencyStage;
  etaMinutes: number;
  unitNumber: string;
  unitType: 'ambulance' | 'air' | 'rescue' | 'paramedic';
  crew: DispatchCrewMember[];
  createdAt: string;
  dispatchedAt?: string;
  arrivedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  hospitalDestination?: string;
  trackingEnabled: boolean;
  currentLocation?: { lat: number; lng: number; updatedAt: string };
}

export interface DispatchCrewMember {
  id: string;
  name: string;
  role: string;
  certification: string[];
}

export interface Testimonial {
  id: string;
  patientId?: string;
  name: string;
  role: string;
  service: string;
  rating: number;
  quote: string;
  initials: string;
  gradient: string;
  verified: boolean;
  createdAt: string;
  serviceSlug?: string;
  doctorId?: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  type: 'success' | 'error' | 'info' | 'warning' | 'loading';
  duration?: number;
  action?: ToastAction;
  dismissible?: boolean;
}

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ApiResponse<T> {
  data: T | null;
  error: ApiError | null;
  meta?: ResponseMeta;
}

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  statusCode: number;
  timestamp: string;
  requestId: string;
}

export interface ResponseMeta {
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: ResponseMeta;
}

export interface SearchFilters {
  query?: string;
  category?: string;
  specialty?: string;
  locationId?: string;
  visitType?: VisitType;
  dateFrom?: string;
  dateTo?: string;
  status?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface TimeSlot {
  start: string;
  end: string;
  available: boolean;
  doctorId: string;
  locationId: string;
  visitType: VisitType;
}

export interface AvailabilityResponse {
  doctorId: string;
  date: string;
  slots: TimeSlot[];
}

export interface InsuranceVerification {
  eligible: boolean;
  copayAmount?: number;
  deductibleRemaining?: number;
  outOfPocketMax?: number;
  priorAuthRequired: boolean;
  networkStatus: 'in-network' | 'out-of-network' | 'unknown';
  coverageDetails?: Record<string, unknown>;
}

export interface BillingSummary {
  patientId: string;
  totalCharges: number;
  insurancePaid: number;
  patientResponsibility: number;
  outstandingBalance: number;
  lastStatementDate?: string;
  nextPaymentDue?: string;
  paymentPlan?: PaymentPlan;
}

export interface PaymentPlan {
  id: string;
  totalAmount: number;
  installments: number;
  frequency: 'weekly' | 'biweekly' | 'monthly';
  nextDueDate: string;
  amountPerInstallment: number;
  autoPay: boolean;
}

export interface HealthRecordAccess {
  patientId: string;
  grantedTo: string;
  grantedToName: string;
  grantedToRole: UserRole;
  permissions: ('read' | 'write' | 'share')[];
  expiresAt?: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  userId: string;
  userRole: UserRole;
  action: string;
  resource: string;
  resourceId: string;
  oldValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
  ipAddress: string;
  userAgent: string;
  timestamp: string;
  success: boolean;
  errorMessage?: string;
}