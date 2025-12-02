# Product Requirements Document (PRD)  
**Project Name:** Mom Companion App  

---

## 1. Executive Summary
The Mom Companion App is an iOS‑only application that provides daily companionship, communication, and health support for an elderly mother. Family members use secondary accounts to share content, set reminders, and monitor wellbeing. The app delivers conversation prompts, voice‑enabled chat, photo sharing, reminders, entertainment, and health check‑ins while staying within a $10 k budget and a 3‑month timeline.

---

## 2. Current Business State
- **Loneliness:** Elderly mother experiences limited daily engagement.  
- **Communication Gap:** No convenient, personalized way to converse or receive updates.  
- **Health Monitoring:** Family cannot easily check mother’s health status remotely.  
- **Constraints:**  
  - Development timeline = 3 months (explicit)  
  - Budget = $10 k (explicit)  
  - Target devices = iOS 14 or later (explicit)  
  - Internet connectivity required for cloud services (explicit)  

---

## 3. Problem Statement
Provide companionship for an elderly mother through a dedicated iOS app.  

---

## 4. Desired Outcome
- Mother feels happy and engaged using the app.  
- Daily conversation prompts, voice chat, photo sharing, reminders, entertainment, and health check‑ins are available.  
- Family members can share content and monitor reminders.  
- Success measured by self‑reported happiness, usage metrics, and health‑check frequency.  

---

## 5. Goals & Objectives
- Increase primary user happiness and sense of companionship.  
- Deliver daily conversation prompts.  
- Enable hands‑free voice‑enabled chat.  
- Facilitate photo sharing.  
- Provide reliable reminder notifications.  
- Offer entertainment (music/video).  
- Support health check‑ins via Apple HealthKit.  

---

## 6. User Personas & Actors
| Actor | Role | Primary Need |
|------|------|--------------|
| **Elderly Mother** (Primary User) | End‑user who receives prompts, chats, photos, reminders, entertainment, and health check‑ins. | Stay mentally active, feel connected, manage daily tasks. |
| **Family Member** (Secondary User) | Caregiver who creates reminders, shares photos, and monitors health data. | Support mother’s routine and wellbeing. |

*(Both actors are explicitly mentioned in the transcript.)*

---

## 7. Scope V0 (MVP)

### 7.1 Must‑Have Features (In Scope – Required for MVP)
| Feature | Module | Complexity |
|---------|--------|------------|
| Provide companionship for an elderly mother through a dedicated iOS app | activity_monitoring_module | Med |
| Daily conversation prompts | conversation_prompt_module | Low |
| Voice‑enabled chat | voice_chat_module | High |
| Photo sharing | photo_sharing_module | Med |
| Reminders | reminder_management_module | Low |
| Health check‑ins | health_checkin_module | Med |

### 7.2 Nice‑to‑Have Features (In Scope – Optional)
| Feature | Module | Complexity |
|---------|--------|------------|
| Entertainment content | activity_monitoring_module | Med |
| Share photos and monitor reminders | reminder_management_module | Low |

### 7.3 Out of Scope (Not Included in MVP)
- Social media integration beyond basic photo sharing  
- Advanced analytics/dashboard for caregivers  
- Multi‑language support  
- Wearable device integration  

These items will NOT be built in this version to keep scope within budget and timeline.

---

## 8. Features & Requirements  

### 8.1 Provide Companionship (Overall System Requirement)
- **Behavior:** The app must be installable on iOS 14+ devices and launch a personalized home screen for the primary user.  
- **Inputs:** User authentication token, device OS version.  
- **Outputs:** Home UI showing daily prompt, reminder badge, health summary.  
- **Acceptance Criteria:**  
  - App launches within 2 seconds on iPhone 12 (baseline device).  
  - Home screen displays at least one prompt or reminder within 1 second of login.  
- **Error Cases:**  
  - If OS < 14, show “Upgrade required” message and block access.  
  - If authentication fails, display “Login failed – try again” and allow retry up to 3 times.  
- **Performance:** Launch latency ≤ 2 s, CPU usage ≤ 15 % during idle.  

### 8.2 Daily Conversation Prompts
- **Behavior:** Backend generates one text prompt per day per primary user at 09:00 local time.  
- **Inputs:** User ID, date.  
- **Processing:** Prompt generation function (could use AI; not specified) stores prompt in Firestore.  
- **Outputs:** Prompt text displayed in the app; push notification sent.  
- **Acceptance Criteria:**  
  - Prompt delivered to 100 % of active users each day.  
  - Prompt response recorded within 5 seconds of user submission.  
- **Error Cases:**  
  - If prompt generation fails, retry up to 3 times with exponential backoff (1 s, 2 s, 4 s).  
  - If still fails, send “No prompt today – try tomorrow” notification.  
- **Performance:** Generation latency ≤ 1 s (assumed based on typical cloud function).  

### 8.3 Voice‑Enabled Chat
- **Behavior:** Users can start a voice chat session; speech is transcribed to text and optionally synthesized back to speech.  
- **Inputs:** Microphone audio stream, target user ID.  
- **Processing:** Apple Speech framework transcribes audio → text; optional Text‑to‑Speech for playback.  
- **Outputs:** Real‑time transcript displayed; audio sent to remote participant via WebRTC (implementation TBD).  
- **Acceptance Criteria:**  
  - Speech‑to‑text accuracy ≥ 85 % for typical elderly voice (assumed based on Apple Speech).  
  - End‑to‑end latency ≤ 2 seconds from spoken word to remote audio.  
  - Session logs stored with duration and participants.  
- **Error Cases:**  
  - If transcription fails, fallback to manual text entry.  
  - If network drops, attempt reconnection 3 times; on failure, end session with “Connection lost” message.  
- **Performance:** CPU usage ≤ 20 % during active call on iPhone 12.  

### 8.4 Photo Sharing
- **Behavior:** Secondary user uploads a photo; primary user receives notification and can view it.  
- **Inputs:** Image file (≤ 5 MB), optional caption, uploader ID, recipient ID.  
- **Processing:** Upload to Firebase Storage; metadata stored in Firestore.  
- **Outputs:** Push notification to recipient; in‑app photo viewer loads image URL.  
- **Acceptance Criteria:**  
  - Upload completes within 3 seconds for 5 MB image on 4G (assumed).  
  - Notification delivered within 2 seconds of upload.  
  - Photo view loads within 2 seconds.  
- **Error Cases:**  
  - If upload fails, retry 2 times with backoff (2 s, 4 s).  
  - If storage quota exceeded, notify uploader “Storage limit reached”.  
- **Performance:** Storage bandwidth ≤ 2 Mbps per upload (assumed).  

### 8.5 Reminders
- **Behavior:** Secondary user creates a reminder; primary user receives push notification at scheduled time.  
- **Inputs:** Title, datetime, optional voice/text note, owner ID, target user ID.  
- **Processing:** Store in Firestore; schedule local notification via APNs.  
- **Outputs:** Notification with title and note; UI to acknowledge.  
- **Acceptance Criteria:**  
  - Reminder fires at scheduled time with ≤ 5 seconds variance.  
  - Acknowledgement updates status in Firestore within 2 seconds.  
- **Error Cases:**  
  - If scheduling fails, fallback to local device alarm.  
  - If notification delivery fails, log error and retry once.  
- **Performance:** Notification latency ≤ 5 seconds.  

### 8.6 Health Check‑Ins
- **Behavior:** At configured times, the app prompts the primary user to complete a health questionnaire and reads data from Apple HealthKit.  
- **Inputs:** HealthKit permissions, questionnaire responses.  
- **Processing:** Aggregate HealthKit metrics (steps, heart rate, sleep) and store in Firestore.  
- **Outputs:** Summary view for primary and secondary users; alert if out‑of‑range.  
- **Acceptance Criteria:**  
  - Health data read within 2 seconds of request.  
  - Questionnaire submission stored within 1 second.  
  - Alert sent to secondary user if any metric exceeds predefined thresholds (e.g., heart rate > 120 bpm).  
- **Error Cases:**  
  - If HealthKit permission denied, show “Enable Health permissions” and skip data collection.  
  - If read fails, retry once; on second failure, log and continue without data.  
- **Performance:** Data sync latency ≤ 3 seconds.  

### 8.7 Entertainment Content (Nice‑to‑Have)
- **Behavior:** Primary user can browse and play curated videos/music.  
- **Inputs:** Content selection, playback request.  
- **Processing:** Stream from CDN (provider not specified).  
- **Outputs:** Media playback UI.  
- **Acceptance Criteria:** Playback starts within 2 seconds of selection.  
- **Error Cases:** If streaming fails, show “Unable to load content – try later”.  
- **Performance:** Buffering ≤ 3 seconds.  

---

## 9. User Stories & Use Cases  

| ID | User Story | Acceptance Criteria |
|----|------------|---------------------|
| US‑01 | As a **primary_user**, I want daily conversation prompts, so I stay mentally engaged. | Prompt appears each day; user can submit a response; response stored. |
| US‑02 | As a **primary_user**, I want voice‑enabled chat, so I can talk hands‑free with my family and feel connected. | Call connects; speech transcribed; both parties hear each other; call duration logged. |
| US‑03 | As a **primary_user**, I want medication and appointment reminders, so I never miss important health tasks. | Reminder notification arrives at correct time; user can acknowledge; status updates. |
| US‑04 | As a **primary_user**, I want to share photos with my family, so we stay updated on each other's lives. | Photo upload succeeds; recipient receives notification; photo view works. |
| US‑05 | As a **primary_user**, I want regular health check‑ins, so my caregiver can monitor my wellbeing. | Health questionnaire appears; data saved; alerts sent if abnormal. |
| US‑06 | As a **primary_user**, I want entertainment content like music and videos, so I can enjoy leisure activities. | Content list loads; playback starts within 2 seconds. |
| US‑07 | As a **primary_user**, I want companionship through a dedicated iOS app, so I feel less isolated and more supported. | All core features (prompt, chat, photo, reminder, health) function together daily. |
| US‑08 | As a **secondary_user**, I want to share photos and monitor reminders for the primary_user, so I can support their routine and wellbeing. | Can upload photos, create reminders; both actions trigger notifications to primary_user. |

---

## 10. User Flows  

### 10.1 Daily Conversation Engagement
1. System sends push notification at 09:00.  
2. Primary user opens app (or taps notification).  
3. App displays today’s prompt (retrieved from Firestore).  
4. User selects **Text** or **Voice** response.  
5. If Voice, Apple Speech transcribes to text.  
6. User submits response.  
7. Response stored; activity log updated.  
8. Success message shown.  

### 10.2 Voice Chat Interaction Flow
1. Either user taps **Voice Chat** button.  
2. App initiates connection via voice_chat_module.  
3. Apple Speech starts listening; streams audio to remote participant.  
4. Remote participant hears audio; can reply similarly.  
5. Call ends when either user taps **End**.  
6. Call duration logged in activity_monitoring_module.  

### 10.3 Photo Sharing Flow
1. Secondary user opens **Photo Sharing** screen.  
2. Selects or captures image (≤ 5 MB).  
3. Adds optional caption.  
4. Press **Share** → upload to Firebase Storage.  
5. Metadata written to Firestore.  
6. Push notification sent to primary user.  
7. Primary user opens notification, views photo in app.  

### 10.4 Reminder Creation & Notification Flow
1. Secondary user logs in, navigates to **Reminders**.  
2. Taps **Create**, enters title, date/time, optional note.  
3. Saves → reminder stored in Firestore.  
4. Cloud Function schedules APNs push for the specified time.  
5. At scheduled time, primary user receives push.  
6. User taps notification, views reminder, taps **Acknowledge**.  
7. Acknowledgement updates reminder status in Firestore.  

### 10.5 Entertainment Content Consumption Flow
1. Primary user selects **Entertainment** tab.  
2. List of videos/music loads from CDN (provider not specified).  
3. User taps an item.  
4. Media player streams content; playback starts within 2 seconds.  
5. User can pause, stop, or exit.  

### 10.6 Health Check‑In Flow
1. At configured time, push notification prompts health check‑in.  
2. User opens app, sees questionnaire and recent HealthKit metrics.  
3. User answers questions (e.g., mood, pain).  
4. App reads HealthKit data (steps, heart rate).  
5. All data stored in HealthCheckIn collection.  
6. If any metric exceeds predefined thresholds, Cloud Function sends alert to secondary user.  

---

## 11. Technical Architecture  

### 11.1 Components
| Component | Type | Description |
|-----------|------|-------------|
| iOS Mobile App | Client | SwiftUI front‑end for primary and secondary users. |
| Firebase Authentication | Service | Handles user login and token issuance. |
| Firestore Database | Service | Stores users, prompts, messages, photos metadata, reminders, health data. |
| Firebase Cloud Functions | Service | Backend logic for notifications, prompt generation, health scheduling. |
| Firebase Storage | Service | Stores photo binaries and voice recordings. |
| Apple Speech Framework | Library | Performs speech‑to‑text and text‑to‑speech locally. |
| Apple HealthKit Integration | Library | Reads health metrics from device. |
| Push Notification Service (APNs) | Service | Delivers push notifications. |

### 11.2 Data Flow & Error Handling
1. **User Action → App UI** – UI sends request to Cloud Function via HTTPS.  
2. **Cloud Function → Firestore/Storage** – Writes/reads data.  
3. **Firestore → Real‑time Listener** – UI updates instantly.  
4. **Apple Speech** – Processes audio locally; on failure, fallback to manual text entry.  
5. **HealthKit** – Reads data; if permission denied, UI prompts user to enable.  
6. **Push Notification** – Cloud Function triggers APNs; if APNs returns error, retry 2 times with exponential backoff (1 s, 2 s).  

*External services not used in this project (e.g., SERP API, large language models) are **not applicable** (explicit).*

### 11.3 Retry & Fallback Strategies
- **Cloud Functions:** Retry on transient errors up to 3 times (backoff 1 s, 2 s, 4 s).  
- **Firebase Storage Uploads:** Retry 2 times (2 s, 4 s).  
- **Apple Speech:** If transcription fails, present manual text entry field.  
- **APNs:** If push fails, schedule a local notification as backup.  

### 11.4 Performance & Scalability (Assumed)
- **Latency:** UI actions ≤ 2 seconds; backend processing ≤ 1 second.  
- **Throughput:** Support up to 500 concurrent users (assumed based on modest family network).  
- **Scalability:** Firebase auto‑scales; no manual provisioning required.  

---

## 12. Data Model  
*(Entities and relationships are taken directly from source data.)*  

### 12.1 Entities
- **User** – fields: user_id, name, role (PrimaryUser/FamilyMember), email, created_at.  
- **ConversationPrompt** – fields: prompt_id, text, date.  
- **ChatMessage** – fields: message_id, sender_id, receiver_id, content, voice_blob_url (optional), timestamp.  
- **Photo** – fields: photo_id, uploader_id, url, caption, uploaded_at.  
- **Reminder** – fields: reminder_id, owner_id, title, datetime, is_recurring.  
- **EntertainmentContent** – fields: content_id, type (video/music/game), url, title.  
- **HealthCheckIn** – fields: checkin_id, user_id, timestamp, metrics (map).  

### 12.2 Relationships
- User ↔︎ ChatMessage (one‑to‑many)  
- User ↔︎ Photo (one‑to‑many)  
- User ↔︎ Reminder (one‑to‑many)  
- User ↔︎ HealthCheckIn (one‑to‑many)  
- User ↔︎ ConversationPrompt (one‑to‑many)  
- User ↔︎ EntertainmentContent (many‑to‑many)  

*(All relationships are explicit in source.)*

---

## 13. Business Rules
- App runs on iOS 14+ (explicit).  
- Internet required for all Firebase services (explicit).  
- Budget ≤ $10 k (explicit).  
- Project delivery ≤ 3 months (explicit).  
- No HIPAA/GDPR compliance required (explicit).  
- Primary user is a single elderly mother; family members have limited interaction (explicit).  
- All data stored in Firebase; authentication via Firebase Auth (explicit).  
- Voice‑enabled chat must use Apple Speech framework (explicit).  
- Health check‑ins must integrate with Apple HealthKit (explicit).  

---

## 14. Non‑Functional Requirements (NFRs)

| NFR | Requirement | Note |
|-----|-------------|------|
| **Latency** | UI actions (prompt load, photo view, reminder ack) ≤ 2 seconds. | (assumed based on typical mobile UX) |
| **Availability** | System uptime ≥ 99 % during 9 am‑5 pm EST. | (assumed) |
| **Security** | All data at rest encrypted (Firebase default). API keys stored in environment variables only. | (explicit for Firebase) |
| **Privacy** | Health data stored encrypted; transmitted over TLS. | (assumed) |
| **Scalability** | Support up to 500 concurrent users without degradation. | (assumed) |
| **Cost Ceiling** | Monthly Firebase spend ≤ $500; total ≤ $10 k for project. | (explicit budget) |
| **Retry Logic** | External calls (Firebase, APNs) retry up to 3 times with exponential backoff. | (explicit) |
| **Rate‑Limit Handling** | Respect Firebase rate limits; queue requests if limit reached, backoff 60 s. | (assumed) |
| **Error Logging** | All errors logged with context to Firebase Crashlytics. | (assumed) |
| **Device Compatibility** | iPhone 8 and newer (iOS 14+). | (inferred from OS requirement) |
| **Accessibility** | UI supports VoiceOver and larger text sizes. | (assumed based on senior audience) |

---

## 15. Notifications
| Trigger | Recipient | Channel | Description |
|---------|-----------|---------|-------------|
| Reminder time reached | Primary User | Push notification | Alert user to perform scheduled activity |
| Daily conversation prompt generated | Primary User | Push notification | Notify user of new prompt |
| Family member shares a photo | Primary User | Push notification | Inform user a new photo is available |
| Health check‑in scheduled time | Primary User | Push notification | Prompt user to complete health check‑in |
| Health alert (out‑of‑range metric) | Secondary User | Push notification | Notify caregiver of potential issue |

*(All triggers are explicit in source.)*

---

## 16. Roles & Permissions
| Role | Permissions |
|------|-------------|
| **PrimaryUser** | view_conversation_prompts, participate_in_voice_chat, view_photos, receive_and_acknowledge_reminders, access_entertainment_content, perform_health_check_ins |
| **FamilyMember** | upload_photos, set_or_modify_reminders, send_voice_chat_messages, view_conversation_prompts, view_entertainment_content |

*(Roles and permissions are taken directly from source.)*

---

## 17. Success Metrics
| Metric | Baseline | Target | Tolerance | Measurement Source |
|--------|----------|--------|-----------|--------------------|
| Daily Active Users (DAU) | To be determined | ≥ 80 % of enrolled primary users daily | ± 5 % | Firebase Analytics |
| Prompt Completion Rate | To be determined | ≥ 70 % of daily prompts answered | ± 5 % | Firestore prompt interaction logs |
| Reminder Acknowledgement Rate | To be determined | ≥ 90 % of reminders acknowledged | ± 3 % | Firestore reminder status |
| Health Check‑In Frequency | To be determined | ≥ 3 check‑ins per week per user | ± 1 % | HealthCheckIn records |
| User Satisfaction (Qualitative) | To be determined | Average Likert score ≥ 4 (out of 5) | ± 0.5 | Post‑beta survey |

*(Baseline, target, and tolerance values are **To be determined** during design phase.)*

---

## 18. Dependencies
- **Firebase Authentication, Firestore, Cloud Functions, Storage** – required for backend.  
- **Apple Speech framework** – required for voice processing.  
- **Apple HealthKit** – required for health data.  
- **Third‑party media CDN** – for entertainment content (optional).  
- **Design assets & UI guidelines** – to be provided by design team (To be determined).  

---

## 19. Assumptions
- App will be built exclusively for iOS using Swift/SwiftUI. *(explicit)*  
- Users have reliable internet connectivity. *(explicit)*  
- Third‑party services will be used for speech‑to‑text, media storage, and health data integration. *(explicit)*  
- Family members can create secondary accounts for sharing content and monitoring reminders. *(explicit)*  
- $10 k budget includes third‑party service fees and basic backend hosting. *(explicit)*  
- No regulatory compliance (HIPAA, GDPR) is required for health data. *(explicit)*  

---

## 20. Risks & Mitigations
1. **Budget constraint may limit testing and polish** – *Severity: Medium*  
   *Mitigation:* Prioritize core MVP features; use automated Firebase test labs; allocate contingency for critical bugs.  

2. **Reliance on constant internet connectivity for Firebase services** – *Severity: High*  
   *Mitigation:* Implement graceful offline handling with local cache and sync when connection restores.  

3. **Firebase service outage could disrupt app functionality** – *Severity: Medium*  
   *Mitigation:* Add retry logic and fallback UI messages; monitor Firebase status dashboard.  

4. **Apple Speech framework may misinterpret elderly voice patterns** – *Severity: Low*  
   *Mitigation:* Provide manual text entry fallback; tune speech recognition settings; conduct user testing with target demographic.  

5. **Health data handling without compliance may expose privacy concerns** – *Severity: Medium*  
   *Mitigation:* Store health metrics locally when possible; encrypt any transmitted data; include clear consent UI.  

6. **iOS version fragmentation (iOS 14+ devices)** – *Severity: Low*  
   *Mitigation:* Test on minimum supported version and latest version; use SwiftUI features compatible with iOS 14.  

7. **Push notification delivery failures (APNs) leading to missed reminders** – *Severity: Medium*  
   *Mitigation:* Schedule local notifications as backup; log delivery status for monitoring.  

8. **Timeline of 3 months may be insufficient for thorough beta testing** – *Severity: High*  
   *Mitigation:* Adopt iterative development with early user feedback; limit scope to core features for beta.  

--- 

*End of Document*  