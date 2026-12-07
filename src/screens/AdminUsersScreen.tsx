
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import {
  NavigationProp,
  useNavigation,
} from '@react-navigation/native';

import {
  collection,
  onSnapshot,
  QueryDocumentSnapshot,
  DocumentData,
  doc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';

import { auth, db } from '../services/firebase';

// The roles supported by Find A Room.
type UserRole =
  | 'Tenant'
  | 'Landlord'
  | 'Business Owner'
  | 'Admin'
  | 'Other';

// The information displayed for each registered user.
type UserRecord = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: 'Active' | 'Suspended';
  createdAt: unknown;
  suspensionReason?: string;
  suspendedAt?: unknown;
  suspendedBy?: string;
  reactivatedAt?: unknown;
  reactivatedBy?: string;
};

// Navigation destination for viewing a user's full profile.
type AdminUsersNavigationParams = {
  AdminUserDetails: {
    user: UserRecord;
  };
};

const ROLE_FILTERS = [
  'All',
  'Tenant',
  'Landlord',
  'Business Owner',
  'Admin',
] as const;

type RoleFilter = (typeof ROLE_FILTERS)[number];

// Convert a Firestore document into the format used by this screen.
const convertUser = (
  document: QueryDocumentSnapshot<DocumentData>,
): UserRecord => {
  const data = document.data();

  const name =
    data.fullName ||
    data.displayName ||
    data.name ||
    'Name not provided';

  const allowedRoles: UserRole[] = [
    'Tenant',
    'Landlord',
    'Business Owner',
    'Admin',
  ];

  const role = allowedRoles.includes(data.role)
    ? data.role
    : 'Other';

  return {
    id: document.id,
    name: typeof name === 'string' ? name : 'Name not provided',
    email: typeof data.email === 'string' ? data.email : 'No email',
    phone:
      typeof data.phone === 'string'
        ? data.phone
        : typeof data.phoneNumber === 'string'
          ? data.phoneNumber
          : 'No phone number',
    role,

    // Older accounts without accountStatus are treated as Active.
    status:
      data.accountStatus === 'Suspended'
        ? 'Suspended'
        : 'Active',

    createdAt: data.createdAt,
    suspensionReason:
      typeof data.suspensionReason === 'string'
        ? data.suspensionReason
        : undefined,
    suspendedAt: data.suspendedAt,
    suspendedBy: data.suspendedBy,
    reactivatedAt: data.reactivatedAt,
    reactivatedBy: data.reactivatedBy,
  };
};

// Format Firestore timestamps into readable dates.
const formatDate = (value: unknown): string => {
  if (!value) return 'Date unavailable';

  try {
    let date: Date;

    if (
      typeof value === 'object' &&
      value !== null &&
      'toDate' in value &&
      typeof value.toDate === 'function'
    ) {
      date = value.toDate();
    } else if (value instanceof Date) {
      date = value;
    } else if (typeof value === 'string') {
      date = new Date(value);
    } else {
      return 'Date unavailable';
    }

    if (Number.isNaN(date.getTime())) {
      return 'Date unavailable';
    }

    return date.toLocaleDateString();
  } catch {
    return 'Date unavailable';
  }
};

const AdminUsersScreen = () => {
  const navigation =
    useNavigation<NavigationProp<AdminUsersNavigationParams>>();

  // useState stores information that can change while the screen is open.
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [searchText, setSearchText] = useState('');
  const [selectedRole, setSelectedRole] = useState<RoleFilter>('All');

  // These states control the suspension modal.
  const [selectedUser, setSelectedUser] =
    useState<UserRecord | null>(null);
  const [suspensionReason, setSuspensionReason] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  // Listen for real-time changes in the Firestore users collection.
  useEffect(() => {
    const usersRef = collection(db, 'users');

    const unsubscribe = onSnapshot(
      usersRef,
      (snapshot) => {
        const userList = snapshot.docs.map(convertUser);

        setUsers(userList);
        setLoading(false);
        setErrorMessage('');
      },
      (error) => {
        console.error('Admin users error:', error);

        setErrorMessage(
          'Unable to load users. Check administrator access and Firestore rules.',
        );

        setLoading(false);
      },
    );

    // Stop listening when the screen is closed.
    return () => unsubscribe();
  }, []);

  // Filter users according to the search box and selected role.
  const filteredUsers = useMemo(() => {
    const search = searchText.trim().toLowerCase();

    return users.filter((user) => {
      const matchesRole =
        selectedRole === 'All' || user.role === selectedRole;

      const matchesSearch =
        user.name.toLowerCase().includes(search) ||
        user.email.toLowerCase().includes(search) ||
        user.phone.toLowerCase().includes(search);

      return matchesRole && matchesSearch;
    });
  }, [users, searchText, selectedRole]);

  // Count users according to their roles.
  const countRole = (role: UserRole) =>
    users.filter((user) => user.role === role).length;

  const suspendedCount = users.filter(
    (user) => user.status === 'Suspended',
  ).length;

  // Open a user's full profile.
  const openUserProfile = (user: UserRecord) => {
    navigation.navigate('AdminUserDetails', { user });
  };

  // Open the suspension modal for the selected user.
  const openSuspendModal = (user: UserRecord) => {
    if (user.role === 'Admin') {
      Alert.alert(
        'Action not allowed',
        'Administrator accounts cannot be suspended from this screen.',
      );
      return;
    }

    if (user.id === auth.currentUser?.uid) {
      Alert.alert(
        'Action not allowed',
        'You cannot suspend your own administrator account.',
      );
      return;
    }

    setSelectedUser(user);
    setSuspensionReason('');
    setModalVisible(true);
  };

  // Save the suspension information in Firestore.
  const suspendUser = async () => {
    const reason = suspensionReason.trim();

    if (!selectedUser) return;

    if (!auth.currentUser) {
      Alert.alert('Error', 'Your administrator session has expired.');
      return;
    }

    if (reason.length < 5) {
      Alert.alert(
        'Reason required',
        'Please enter a suspension reason with at least 5 characters.',
      );
      return;
    }

    if (reason.length > 500) {
      Alert.alert(
        'Reason too long',
        'Please keep the reason below 500 characters.',
      );
      return;
    }

    setSaving(true);

    try {
      // Update the selected user's Firestore document.
      await updateDoc(doc(db, 'users', selectedUser.id), {
        accountStatus: 'Suspended',
        suspensionReason: reason,
        suspendedAt: serverTimestamp(),
        suspendedBy: auth.currentUser.uid,
      });

      setModalVisible(false);
      setSelectedUser(null);
      setSuspensionReason('');

      Alert.alert(
        'Account suspended',
        `${selectedUser.name}'s account has been suspended.`,
      );
    } catch (error) {
      console.error('Suspend user error:', error);

      Alert.alert(
        'Unable to suspend account',
        'The update was rejected. Check that the new Firestore security rules have been published.',
      );
    } finally {
      setSaving(false);
    }
  };

  // Reactivate an account while retaining its previous suspension history.
  const reactivateUser = (user: UserRecord) => {
    if (user.role === 'Admin' || user.id === auth.currentUser?.uid) {
      Alert.alert(
        'Action not allowed',
        'This administrator account cannot be changed from this screen.',
      );
      return;
    }

    Alert.alert(
      'Reactivate account',
      `Are you sure you want to reactivate ${user.name}'s account?`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Reactivate',
          onPress: async () => {
            if (!auth.currentUser) {
              Alert.alert(
                'Error',
                'Your administrator session has expired.',
              );
              return;
            }

            try {
              await updateDoc(doc(db, 'users', user.id), {
                accountStatus: 'Active',
                reactivatedAt: serverTimestamp(),
                reactivatedBy: auth.currentUser.uid,
              });

              Alert.alert(
                'Account reactivated',
                `${user.name}'s account has been reactivated.`,
              );
            } catch (error) {
              console.error('Reactivate user error:', error);

              Alert.alert(
                'Unable to reactivate account',
                'The update was rejected. Check that the new Firestore security rules have been published.',
              );
            }
          },
        },
      ],
    );
  };

  // Display one user card.
  const renderUser = ({ item }: { item: UserRecord }) => {
    const isAdmin = item.role === 'Admin';
    const isCurrentUser = item.id === auth.currentUser?.uid;

    return (
      <View style={styles.userCard}>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => openUserProfile(item)}
        >
          <View style={styles.userTopRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {item.name.charAt(0).toUpperCase()}
              </Text>
            </View>

            <View style={styles.userMainDetails}>
              <Text style={styles.userName}>{item.name}</Text>
              <Text style={styles.userEmail}>{item.email}</Text>
            </View>

            <View style={styles.roleBadge}>
              <Text style={styles.roleText}>{item.role}</Text>
            </View>
          </View>

          <View style={styles.userDivider} />

          <Text style={styles.detailText}>
            Phone: {item.phone}
          </Text>

          <View style={styles.statusRow}>
            <Text style={styles.detailText}>
              Account status:
            </Text>

            <View
              style={[
                styles.statusBadge,
                item.status === 'Suspended'
                  ? styles.suspendedBadge
                  : styles.activeBadge,
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  item.status === 'Suspended'
                    ? styles.suspendedText
                    : styles.activeText,
                ]}
              >
                {item.status}
              </Text>
            </View>
          </View>

          {item.status === 'Suspended' && item.suspensionReason ? (
            <Text style={styles.reasonText}>
              Suspension reason: {item.suspensionReason}
            </Text>
          ) : null}

          {item.status === 'Suspended' && item.suspendedAt ? (
            <Text style={styles.detailText}>
              Suspended on: {formatDate(item.suspendedAt)}
            </Text>
          ) : null}

          <Text style={styles.detailText}>
            Registered: {formatDate(item.createdAt)}
          </Text>

          <Text style={styles.idText}>
            User ID: {item.id}
          </Text>

          <View style={styles.viewProfileRow}>
            <Text style={styles.viewProfileText}>
              View full profile
            </Text>
            <Text style={styles.arrowText}>›</Text>
          </View>
        </TouchableOpacity>

        {/* Do not show account controls for Admin accounts or yourself. */}
        {!isAdmin && !isCurrentUser && (
          <View style={styles.actionRow}>
            {item.status === 'Active' ? (
              <TouchableOpacity
                style={styles.suspendButton}
                onPress={() => openSuspendModal(item)}
                disabled={saving}
              >
                <Text style={styles.actionButtonText}>
                  Suspend Account
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.reactivateButton}
                onPress={() => reactivateUser(item)}
              >
                <Text style={styles.actionButtonText}>
                  Reactivate Account
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#123B2A" />
        <Text style={styles.loadingText}>
          Loading registered users...
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={filteredUsers}
        keyExtractor={(item) => item.id}
        renderItem={renderUser}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View>
            <Text style={styles.heading}>User Management</Text>

            <Text style={styles.subtitle}>
              View, monitor, suspend and reactivate Find A Room users.
            </Text>

            {errorMessage ? (
              <Text style={styles.errorText}>{errorMessage}</Text>
            ) : null}

            <View style={styles.totalCard}>
              <Text style={styles.totalNumber}>{users.length}</Text>
              <Text style={styles.totalLabel}>
                Total Registered Users
              </Text>
            </View>

            <View style={styles.summaryGrid}>
              <View style={styles.summaryCard}>
                <Text style={styles.summaryNumber}>
                  {countRole('Tenant')}
                </Text>
                <Text style={styles.summaryLabel}>Tenants</Text>
              </View>

              <View style={styles.summaryCard}>
                <Text style={styles.summaryNumber}>
                  {countRole('Landlord')}
                </Text>
                <Text style={styles.summaryLabel}>Landlords</Text>
              </View>

              <View style={styles.summaryCard}>
                <Text style={styles.summaryNumber}>
                  {countRole('Business Owner')}
                </Text>
                <Text style={styles.summaryLabel}>
                  Business Owners
                </Text>
              </View>

              <View style={styles.summaryCard}>
                <Text style={styles.summaryNumber}>
                  {countRole('Admin')}
                </Text>
                <Text style={styles.summaryLabel}>Admins</Text>
              </View>

              <View style={styles.summaryCard}>
                <Text style={styles.summaryNumber}>
                  {suspendedCount}
                </Text>
                <Text style={styles.summaryLabel}>
                  Suspended Accounts
                </Text>
              </View>
            </View>

            <Text style={styles.sectionHeading}>
              Search Users
            </Text>

            <TextInput
              style={styles.searchInput}
              placeholder="Search by name, email or phone..."
              placeholderTextColor="#888"
              value={searchText}
              onChangeText={setSearchText}
              autoCapitalize="none"
            />

            <Text style={styles.sectionHeading}>
              Filter by Role
            </Text>

            <View style={styles.filterContainer}>
              {ROLE_FILTERS.map((role) => (
                <TouchableOpacity
                  key={role}
                  style={[
                    styles.filterButton,
                    selectedRole === role && styles.activeFilter,
                  ]}
                  onPress={() => setSelectedRole(role)}
                >
                  <Text
                    style={[
                      styles.filterText,
                      selectedRole === role && styles.activeFilterText,
                    ]}
                  >
                    {role}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.sectionHeading}>
              Registered Users ({filteredUsers.length})
            </Text>
          </View>
        }
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            No users found. Try changing your search or filter.
          </Text>
        }
      />

      {/* Suspension reason modal. Modal works on both Android and iOS. */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!saving) setModalVisible(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              Suspend User Account
            </Text>

            <Text style={styles.modalSubtitle}>
              User: {selectedUser?.name}
            </Text>

            <Text style={styles.reasonLabel}>
              Explain why this account is being suspended:
            </Text>

            <TextInput
              style={styles.reasonInput}
              placeholder="Enter suspension reason..."
              placeholderTextColor="#888"
              value={suspensionReason}
              onChangeText={setSuspensionReason}
              multiline
              textAlignVertical="top"
              maxLength={500}
              editable={!saving}
            />

            <Text style={styles.characterCount}>
              {suspensionReason.length}/500 characters
            </Text>

            <View style={styles.modalButtonRow}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setModalVisible(false)}
                disabled={saving}
              >
                <Text style={styles.cancelButtonText}>
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.confirmSuspendButton}
                onPress={suspendUser}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.actionButtonText}>
                    Confirm Suspension
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default AdminUsersScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F6F5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F4F6F5',
  },
  loadingText: {
    marginTop: 12,
    color: '#123B2A',
  },
  listContent: {
    padding: 16,
    paddingBottom: 30,
  },
  heading: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#123B2A',
  },
  subtitle: {
    fontSize: 13,
    color: '#777',
    marginTop: 5,
    marginBottom: 18,
  },
  totalCard: {
    backgroundColor: '#123B2A',
    padding: 20,
    borderRadius: 14,
    alignItems: 'center',
    marginBottom: 14,
  },
  totalNumber: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  totalLabel: {
    color: '#E0EEE7',
    marginTop: 4,
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  summaryCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    padding: 15,
    borderRadius: 12,
    marginBottom: 10,
    elevation: 2,
  },
  summaryNumber: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#123B2A',
  },
  summaryLabel: {
    fontSize: 12,
    color: '#777',
    marginTop: 4,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#123B2A',
    marginTop: 18,
    marginBottom: 10,
  },
  searchInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: '#222',
  },
  filterContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterButton: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#E5EAE7',
  },
  activeFilter: {
    backgroundColor: '#123B2A',
  },
  filterText: {
    color: '#444',
    fontSize: 12,
  },
  activeFilterText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  userCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    elevation: 2,
  },
  userTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#DDEBE3',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: '#123B2A',
    fontSize: 18,
    fontWeight: 'bold',
  },
  userMainDetails: {
    flex: 1,
    marginLeft: 10,
  },
  userName: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#123B2A',
  },
  userEmail: {
    fontSize: 11,
    color: '#777',
    marginTop: 3,
  },
  roleBadge: {
    backgroundColor: '#E2EEE7',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 15,
  },
  roleText: {
    color: '#123B2A',
    fontSize: 10,
    fontWeight: 'bold',
  },
  userDivider: {
    height: 1,
    backgroundColor: '#EEEEEE',
    marginVertical: 12,
  },
  detailText: {
    fontSize: 12,
    color: '#555',
    marginBottom: 6,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  activeBadge: {
    backgroundColor: '#E2EEE7',
  },
  suspendedBadge: {
    backgroundColor: '#FCE8E8',
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  activeText: {
    color: '#176B3A',
  },
  suspendedText: {
    color: '#B00020',
  },
  reasonText: {
    fontSize: 12,
    color: '#B00020',
    marginBottom: 7,
  },
  idText: {
    fontSize: 10,
    color: '#999',
    marginTop: 5,
  },
  viewProfileRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#EEEEEE',
    marginTop: 12,
    paddingTop: 10,
  },
  viewProfileText: {
    color: '#123B2A',
    fontSize: 12,
    fontWeight: 'bold',
  },
  arrowText: {
    color: '#123B2A',
    fontSize: 22,
  },
  actionRow: {
    borderTopWidth: 1,
    borderTopColor: '#EEEEEE',
    marginTop: 12,
    paddingTop: 12,
  },
  suspendButton: {
    backgroundColor: '#B00020',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  reactivateButton: {
    backgroundColor: '#176B3A',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 12,
  },
  emptyText: {
    textAlign: 'center',
    color: '#777',
    padding: 25,
  },
  errorText: {
    color: '#B00020',
    backgroundColor: '#FCE8E8',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 450,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#123B2A',
  },
  modalSubtitle: {
    fontSize: 13,
    color: '#666',
    marginTop: 6,
    marginBottom: 18,
  },
  reasonLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  reasonInput: {
    minHeight: 110,
    borderWidth: 1,
    borderColor: '#CCCCCC',
    borderRadius: 9,
    padding: 12,
    color: '#222',
    fontSize: 14,
  },
  characterCount: {
    fontSize: 11,
    color: '#888',
    textAlign: 'right',
    marginTop: 5,
  },
  modalButtonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 20,
  },
  cancelButton: {
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#E5EAE7',
  },
  cancelButtonText: {
    color: '#333333',
    fontWeight: '600',
  },
  confirmSuspendButton: {
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#B00020',
    minWidth: 145,
    alignItems: 'center',
  },
});
