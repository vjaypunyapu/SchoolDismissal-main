import { Link } from "wouter";
import { Shield } from "lucide-react";

export default function PrivacyPolicy() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-cyan-50 dark:from-gray-900 dark:to-gray-800 p-8">
      <div className="max-w-4xl mx-auto bg-white dark:bg-gray-800 rounded-lg shadow-lg p-8">
        <div className="flex items-center gap-3 mb-6">
          <Shield className="h-8 w-8 text-blue-600" />
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Privacy Policy</h1>
        </div>
        
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-8">
          Last Updated: October 8, 2025 | Version 1.0
        </p>

        <div className="space-y-8 text-gray-700 dark:text-gray-300">
          <section>
            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">1. Overview</h2>
            <p className="mb-4">
              This Privacy Policy explains how our School Dismissal Management System collects, uses, and protects your personal information and your children's information. We are committed to compliance with FERPA (Family Educational Rights and Privacy Act), COPPA (Children's Online Privacy Protection Act), and GDPR (General Data Protection Regulation).
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">2. Information We Collect</h2>
            <div className="space-y-3">
              <div>
                <h3 className="text-xl font-medium mb-2">Parent/Guardian Information:</h3>
                <ul className="list-disc pl-6 space-y-1">
                  <li>Email address (for login and notifications)</li>
                  <li>Full name</li>
                  <li>Phone number (optional, for SMS notifications)</li>
                  <li>Language preference</li>
                </ul>
              </div>
              <div>
                <h3 className="text-xl font-medium mb-2">Student Information:</h3>
                <ul className="list-disc pl-6 space-y-1">
                  <li>Student name</li>
                  <li>Car number (for pickup identification)</li>
                  <li>Photo (optional, for verification)</li>
                  <li>Grade level</li>
                  <li>Date of birth (for age verification and compliance)</li>
                  <li>Special instructions (medical needs, custody arrangements)</li>
                  <li>Teacher assignment</li>
                </ul>
              </div>
              <div>
                <h3 className="text-xl font-medium mb-2">System Information:</h3>
                <ul className="list-disc pl-6 space-y-1">
                  <li>Check-in and dismissal times</li>
                  <li>IP address (for security and verification)</li>
                  <li>Browser information (for security)</li>
                  <li>Location data (only when using geofencing features, with explicit consent)</li>
                </ul>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">3. FERPA Compliance</h2>
            <p className="mb-4">
              We act as a "school official" under FERPA with legitimate educational interests. Student education records are:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Used solely for the purpose of managing school dismissal and student safety</li>
              <li>Not disclosed to third parties without written parental consent (except as permitted by FERPA)</li>
              <li>Protected with appropriate security measures</li>
              <li>Accessible to parents/guardians for review and correction</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">4. COPPA Compliance (Children Under 13)</h2>
            <p className="mb-4">
              For students under 13 years of age:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>We collect information only with verifiable parental consent</li>
              <li>Parents can review, delete, or refuse further collection of their child's information</li>
              <li>We do not use children's information for marketing or advertising</li>
              <li>We implement heightened security measures for children's data</li>
              <li>Parents can revoke consent at any time through their account settings</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">5. GDPR Compliance (EU Residents)</h2>
            <p className="mb-4">
              If you or your child are located in the EU/EEA, you have the following rights:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li><strong>Right to Access:</strong> Request a copy of all your personal data</li>
              <li><strong>Right to Rectification:</strong> Correct inaccurate information</li>
              <li><strong>Right to Erasure:</strong> Request deletion of your data</li>
              <li><strong>Right to Portability:</strong> Receive your data in a machine-readable format</li>
              <li><strong>Right to Restrict Processing:</strong> Limit how we use your data</li>
              <li><strong>Right to Object:</strong> Object to certain data processing activities</li>
            </ul>
            <p className="mt-3">
              You can exercise these rights through your Account Settings or by contacting the school administrator.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">6. How We Use Your Information</h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>Facilitate safe and efficient student dismissal</li>
              <li>Send real-time notifications about your child's dismissal status</li>
              <li>Verify authorized pickup persons</li>
              <li>Generate QR codes for check-in</li>
              <li>Provide analytics to improve dismissal efficiency (aggregated, anonymized data)</li>
              <li>Communicate school announcements and important updates</li>
              <li>Comply with legal obligations and maintain security</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">7. Data Security</h2>
            <p className="mb-4">
              We implement industry-standard security measures:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Encryption of data in transit (TLS/SSL)</li>
              <li>Secure authentication and session management</li>
              <li>Role-based access controls</li>
              <li>Regular security audits and monitoring</li>
              <li>Audit logging of all data access and modifications</li>
              <li>Secure data centers with physical security</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">8. Data Retention</h2>
            <p className="mb-4">
              We retain your information only as long as necessary:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Active student records: Duration of enrollment plus current academic year</li>
              <li>Check-in/dismissal events: 3 years for safety and security purposes</li>
              <li>Announcements: Until expiration date or 1 year, whichever is sooner</li>
              <li>Audit logs: 7 years for compliance purposes</li>
            </ul>
            <p className="mt-3">
              You can request earlier deletion through a Data Subject Request in your account settings.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">9. Third-Party Services</h2>
            <p className="mb-4">
              We may use the following third-party services:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Cloud hosting services (with FERPA-compliant agreements)</li>
              <li>SMS notification services (only if you opt-in)</li>
              <li>Analytics services (anonymized data only)</li>
            </ul>
            <p className="mt-3">
              All third-party processors sign Data Processing Agreements and comply with applicable privacy laws.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">10. Parental Rights & Controls</h2>
            <p className="mb-4">
              Parents/guardians can:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>View, update, or delete their child's information</li>
              <li>Export all data in a portable format</li>
              <li>Revoke consent for data collection</li>
              <li>Control notification preferences</li>
              <li>Manage authorized pickup persons</li>
              <li>Submit data subject requests for access, correction, or deletion</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">11. Data Breach Notification</h2>
            <p>
              In the event of a data breach affecting personal information, we will notify affected parents/guardians and relevant authorities within 72 hours as required by GDPR and applicable laws.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">12. Changes to This Policy</h2>
            <p>
              We may update this Privacy Policy periodically. We will notify users of material changes via email and require re-acceptance of the updated policy. The current version and date are always displayed at the top of this page.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">13. Contact Us</h2>
            <p className="mb-4">
              For privacy-related questions or to exercise your rights:
            </p>
            <ul className="list-none space-y-2">
              <li>• Email: privacy@school.edu</li>
              <li>• Submit a Data Subject Request through your Account Settings</li>
              <li>• Contact your school administrator</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">14. Regulatory Information</h2>
            <p className="mb-4">
              This service complies with:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>FERPA (20 U.S.C. § 1232g; 34 CFR Part 99)</li>
              <li>COPPA (15 U.S.C. §§ 6501-6506; 16 CFR Part 312)</li>
              <li>GDPR (EU Regulation 2016/679)</li>
              <li>State-specific student privacy laws as applicable</li>
            </ul>
          </section>
        </div>

        <div className="mt-12 pt-6 border-t border-gray-200 dark:border-gray-700">
          <Link href="/">
            <a className="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300" data-testid="link-home">
              ← Return to Home
            </a>
          </Link>
        </div>
      </div>
    </div>
  );
}
