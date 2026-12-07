import type { Timestamp } from 'firebase/firestore';

// Available advertising packages.
export type BusinessPackageId = 'weekly' | 'monthly' | 'yearly';

// Possible payment statuses.
export type BusinessPaymentStatus =
  | 'Pending'
  | 'Successful'
  | 'Failed';

// Describes the information stored for each business advertisement.
export interface Business {
  id: string;

  // Business details.
  businessName: string;
  category: string;
  description: string;

  // Location details.
  location: string;
  address: string;

  // Contact details.
  phone: string;
  whatsapp: string;

  // Optional business photograph.
  imageUrl?: string;

  // Firebase ID of the Business Owner.
  ownerId: string;

  // Advertisement visibility.
  // Only Active advertisements are shown publicly.
  status: 'Active' | 'Inactive';

  // Whether the advertisement has been promoted.
  isSponsored: boolean;

  // Selected advertising package.
  packageId?: BusinessPackageId;
  packageName?: string;
  packagePrice?: number;
  durationDays?: number;

  // Payment information.
  paymentStatus?: BusinessPaymentStatus;
  paymentId?: string;

  // Advertising expiry date.
  expiresAt?: Timestamp;

  // Date the advertisement was created.
  createdAt?: Timestamp;
}