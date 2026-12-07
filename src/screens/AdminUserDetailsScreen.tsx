
import React from 'react';

import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import {
  useNavigation,
  useRoute,
  RouteProp,
  NavigationProp,
} from '@react-navigation/native';

// --------------------------------------------------
// NAVIGATION TYPES
// --------------------------------------------------

type UserProfile = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  status: string;
  createdAt: unknown;
};

// Include both screens in the navigation type.
// This allows us to navigate directly back to AdminUsers.
type AdminUserDetailsRoutes = {
  AdminUsers: undefined;

  AdminUserDetails: {
    user: UserProfile;
  };
};

// --------------------------------------------------
// DATE FORMATTER
// --------------------------------------------------

const formatRegistrationDate = (value: unknown): string => {

  if (!value) {
    return 'Not available';
  }

  try {
    let date: Date;

    // Convert a Firestore Timestamp into a JavaScript Date.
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
      return 'Not available';
    }

    if (Number.isNaN(date.getTime())) {
      return 'Not available';
    }

    return date.toLocaleString();

  } catch {
    return 'Not available';
  }
};

// --------------------------------------------------
// ADMIN USER DETAILS SCREEN
// --------------------------------------------------

const AdminUserDetailsScreen = () => {

  // Access navigation so we can return to User Management.
  const navigation =
    useNavigation<NavigationProp<AdminUserDetailsRoutes>>();

  // Retrieve the selected user's information.
  const route =
    useRoute<
      RouteProp<AdminUserDetailsRoutes, 'AdminUserDetails'>
    >();

  const user = route.params.user;

  // ------------------------------------------------
  // REUSABLE USER DETAIL ROW
  // ------------------------------------------------

  const renderDetail = (
    label: string,
    value: string,
  ) => (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>
        {label}
      </Text>

      <Text style={styles.detailValue}>
        {value}
      </Text>
    </View>
  );

  // ------------------------------------------------
  // RETURN TO USER MANAGEMENT
  // ------------------------------------------------

  const handleBack = () => {

    // Navigate directly to the registered AdminUsers tab.
    // This works even when there is no previous screen.
    navigation.navigate('AdminUsers');
  };

  return (
    <SafeAreaView style={styles.container}>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >

        {/* BACK BUTTON */}
        <TouchableOpacity
          style={styles.backButton}
          activeOpacity={0.7}
          onPress={handleBack}
        >
          <Ionicons
            name="arrow-back"
            size={22}
            color="#123B2A"
          />

          <Text style={styles.backText}>
            Back to User Management
          </Text>
        </TouchableOpacity>

        {/* PAGE HEADING */}
        <Text style={styles.heading}>
          User Profile
        </Text>

        <Text style={styles.subtitle}>
          View registered user information.
        </Text>

        {/* PROFILE HEADER */}
        <View style={styles.profileHeader}>

          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {user.name.charAt(0).toUpperCase()}
            </Text>
          </View>

          <Text style={styles.userName}>
            {user.name}
          </Text>

          <View style={styles.roleBadge}>
            <Text style={styles.roleText}>
              {user.role}
            </Text>
          </View>

        </View>

        {/* USER INFORMATION CARD */}
        <View style={styles.detailsCard}>

          <Text style={styles.sectionHeading}>
            Personal Information
          </Text>

          {renderDetail('Full name', user.name)}

          {renderDetail('Email address', user.email)}

          {renderDetail('Phone number', user.phone)}

          <View style={styles.separator} />

          <Text style={styles.sectionHeading}>
            Account Information
          </Text>

          {renderDetail('Account role', user.role)}

          {renderDetail('Account status', user.status)}

          {renderDetail(
            'Registration date',
            formatRegistrationDate(user.createdAt),
          )}

          <View style={styles.separator} />

          <Text style={styles.sectionHeading}>
            Account Identification
          </Text>

          {renderDetail(
            'Firebase User ID',
            user.id,
          )}

        </View>

        {/* INFORMATION NOTICE */}
        <Text style={styles.notice}>
          This profile is currently read-only.
          Account management actions will be added
          in a later development stage.
        </Text>

        {/* SECOND BACK BUTTON */}
        <TouchableOpacity
          style={styles.bottomBackButton}
          activeOpacity={0.8}
          onPress={handleBack}
        >
          <Ionicons
            name="arrow-back"
            size={18}
            color="#FFFFFF"
          />

          <Text style={styles.bottomBackText}>
            Return to User Management
          </Text>
        </TouchableOpacity>

      </ScrollView>

    </SafeAreaView>
  );
};

export default AdminUserDetailsScreen;

// --------------------------------------------------
// STYLES
// --------------------------------------------------

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: '#F4F6F5',
  },

  content: {
    padding: 18,
    paddingBottom: 35,
  },

  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 12,
    marginBottom: 12,
  },

  backText: {
    color: '#123B2A',
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 8,
  },

  heading: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  subtitle: {
    fontSize: 13,
    color: '#777777',
    marginTop: 5,
    marginBottom: 20,
  },

  profileHeader: {
    alignItems: 'center',
    backgroundColor: '#123B2A',
    borderRadius: 15,
    padding: 23,
    marginBottom: 18,
  },

  avatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#E0EEE6',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },

  avatarText: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#123B2A',
  },

  userName: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: 'bold',
    textAlign: 'center',
  },

  roleBadge: {
    backgroundColor: '#DCEBE2',
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 20,
    marginTop: 10,
  },

  roleText: {
    color: '#123B2A',
    fontSize: 12,
    fontWeight: 'bold',
  },

  detailsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    padding: 16,
    elevation: 2,
  },

  sectionHeading: {
    color: '#123B2A',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 13,
  },

  detailRow: {
    marginBottom: 15,
  },

  detailLabel: {
    color: '#888888',
    fontSize: 11,
    marginBottom: 4,
  },

  detailValue: {
    color: '#222222',
    fontSize: 14,
    fontWeight: '500',
  },

  separator: {
    height: 1,
    backgroundColor: '#EEEEEE',
    marginVertical: 10,
  },

  notice: {
    color: '#777777',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 15,
    textAlign: 'center',
  },

  bottomBackButton: {
    backgroundColor: '#123B2A',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 15,
    borderRadius: 10,
    marginTop: 18,
  },

  bottomBackText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 'bold',
    marginLeft: 8,
  },

});
