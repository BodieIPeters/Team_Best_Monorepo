/**
 * Home route ("/") for Church Match. This one component drives the whole
 * signed-in flow by switching what it renders based on state:
 *
 *   not signed in -> Sign In / Register card
 *   signed in     -> 'quiz'      : PreferenceQuiz        (SRS User Story 3)
 *                    'results'   : QuizResults           (SRS User Story 4)
 *                    'directory' : searchable church list with favorites + feedback
 *                    'account'   : AccountScreen: username, quiz answers, notifications
 *
 * Flow: sign in -> quiz -> (Submit) results -> (Return Home) directory.
 *       "Skip for now" on the quiz goes straight to the directory.
 *       The Account button in the header opens 'account'; Return Home goes to the directory.
 *
 * The student can retake the quiz from the results screen (SRS User Story 15)
 * or update their preferences from the directory (SRS User Story 26). Both
 * reopen the quiz pre-filled with their current answers so they don't start
 * over; submitting updates the recommendations.
 *
 * Churches are loaded from the server on start-up (api/churches.ts). The
 * results and directory screens show a spinner while loading and a Retry
 * button if the server can't be reached.
 *
 * NOTE: sign-in still accepts any non-empty username, and favorites, feedback
 * and quiz answers live only in React state, so they reset when the app reloads.
 */
import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  FlatList,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Church } from '@/constants/mockChurches';
import { getChurches } from '@/api/churches';
import { ChurchCard } from '@/components/ChurchCard';
import { FilterChipGroup, FilterOption } from "@/components/FilterChipGroup";
import { AccountScreen } from "@/components/AccountScreen";
import { PreferenceQuiz } from '@/components/PreferenceQuiz';
import { QuizResults } from '@/components/QuizResults';
import { QuizAnswers } from '@/constants/quizQuestions';
import { recommendChurches } from '@/utils/recommendChurches';
import { ForgotPassword } from '@/components/ForgotPassword';

/** Which page a signed-in student is on. Sign-in (and every re-sign-in) starts at 'quiz'. */
type Screen = 'quiz' | 'results' | 'directory' | 'account';


/** Steps shown in the "How does this app work?" box on the sign-in screen (Kanban story #62). */
const HOW_IT_WORKS_STEPS = [
  'Create an account or sign in.',
  'Answer a few questions about what you want in a church.',
  'See churches that match your answers.',
  'Search, filter, and save your favorites.',
  'Leave a comment to help other students.',
];


/** Distance choices for the directory filter (Kanban story #46). null means any distance. */
const DISTANCE_OPTIONS: { label: string; miles: number | null }[] = [
  { label: 'Any distance', miles: null },
  { label: 'Within 3 mi', miles: 3 },
  { label: 'Within 5 mi', miles: 5 },
  { label: 'Within 10 mi', miles: 10 },
];

export default function HomeScreen() {
  // --- Sign-in state ---
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false); // which auth tab is active
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState(''); // not checked yet: no backend
  const [authError, setAuthError] = useState(''); // message under the password box (story #137)

  // --- Church data from the server, shared by the results and directory screens ---
  const [churches, setChurches] = useState<Church[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [favorites, setFavorites] = useState<string[]>([]); // IDs of saved churches

  // --- Directory filters ---
  const [searchQuery, setSearchQuery] = useState('');
  const [showOnlyFavorites, setShowOnlyFavorites] = useState(false);
  const [selectedDenomination, setSelectedDenomination] = useState('All');
  const [selectedWorshipStyle, setSelectedWorshipStyle] = useState('All');
  const [selectedSize, setSelectedSize] = useState('All'); // church size filter (story #121)
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [showForgot, setShowForgot] = useState(false); // forgot-password screen (story #60)
  const [showWelcome, setShowWelcome] = useState(true); // welcome screen shows first (story #37)
  const [maxDistance, setMaxDistance] = useState<number | null>(null); // null = any distance
  const [notificationsOn, setNotificationsOn] = useState(true); // changed on the account page (stories #55 & #56)
  // --- Quiz flow ---
  const [screen, setScreen] = useState<Screen>('quiz');
   // null until the quiz is submitted; skipping the quiz leaves it null.
  const [quizAnswers, setQuizAnswers] = useState<QuizAnswers | null>(null);
  // The "notebook": each username that has been through the quiz, with their answers (null = they skipped).
  const [savedQuizzes, setSavedQuizzes] = useState<Record<string, QuizAnswers | null>>({});
  const [feedbackAuthors, setFeedbackAuthors] = useState<Record<string, string[]>>({}); // who wrote each comment, per church (story #139)

  /** Fetches churches from the server, tracking loading and error state. */
  async function loadChurches() {
    try {
      setLoading(true);
      setError('');
      setChurches(await getChurches());
    } catch (err) {
      setError('Unable to connect to the server');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  // Load once when the app opens, so data is usually ready by the time the quiz is done.
  useEffect(() => {
    loadChurches();
  }, []);

  /** Signs the student in (placeholder: any non-empty username works) and opens the quiz. */
      const handleAuth = () => {
    // A password made only of spaces is not allowed (story #137).
    if (password.length > 0 && password.trim() === '') {
      setAuthError("Password can't be only spaces.");
      return;
    }
    setAuthError('');
    if (username.trim()) {
      setIsLoggedIn(true);
      // A returning student (same username as earlier this session) skips the quiz (story #124).
      const key = username.trim().toLowerCase();
      if (key in savedQuizzes) {
        setQuizAnswers(savedQuizzes[key]);
        setScreen('directory');
      } else {
        setScreen('quiz');
      }
    }
  };

  /**
   * Signs out and clears this student's session, so the next person on a
   * shared device starts fresh at the quiz (SRS User Story 24).
   */
  const handleLogout = () => {
    setIsLoggedIn(false);
    setUsername('');
    setPassword('');
    setSearchQuery('');
    setShowOnlyFavorites(false);
    setSelectedDenomination('All');
    setSelectedWorshipStyle('All');
    setMaxDistance(null);
    setSelectedSize('All');
    setNotificationsOn(true);
    setScreen('quiz');
    setQuizAnswers(null);
  };

    /** Saves the submitted quiz answers, remembers them for this username (story #124), and shows the results screen. */
  const handleQuizSubmit = (answers: QuizAnswers) => {
    setQuizAnswers(answers);
    setSavedQuizzes((prev) => ({ ...prev, [username.trim().toLowerCase()]: answers }));
    setScreen('results');
  };

  /** "Skip for now": remembers this username has seen the quiz, so it is not shown again (story #124). */
  const handleQuizSkip = () => {
    setSavedQuizzes((prev) => ({ ...prev, [username.trim().toLowerCase()]: quizAnswers }));
    setScreen('directory');
  };

  /**
   * Reopens the quiz pre-filled with the student's current answers so they can
   * update their preferences without starting over (SRS User Stories 15 & 26).
   */
  const handleRetakeQuiz = () => {
    setScreen('quiz');
  };

  /** Saves a church if it isn't saved yet, or removes it if it is (SRS User Stories 13 & 14). */
  const toggleFavorite = (id: string) => {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((favId) => favId !== id) : [...prev, id]
    );
  };

  /** Appends a feedback comment to one church (SRS User Story 18). */
  const handleAddFeedback = (id: string, newFeedback: string) => {
  // Remember who wrote this comment, so only they can edit or delete it (story #139).
    const position = churches.find((church) => church.id === id)?.userFeedback.length ?? 0;
    const author = username.trim().toLowerCase();
    setFeedbackAuthors((prev) => {
      const list = [...(prev[id] ?? [])];
      while (list.length < position) list.push('');
      list[position] = author;
      return { ...prev, [id]: list };
    }); 
    setChurches((prevChurches) =>
      prevChurches.map((church) =>
        church.id === id
          ? { ...church, userFeedback: [...church.userFeedback, newFeedback] }
          : church
      )
    );
  };
  
    /** Replaces one feedback comment on a church (Kanban story #54). */
  const handleEditFeedback = (id: string, index: number, newFeedback: string) => {
    setChurches((prevChurches) =>
      prevChurches.map((church) =>
        church.id === id
          ? {
              ...church,
              userFeedback: church.userFeedback.map((fb, i) =>
                i === index ? newFeedback : fb
              ),
            }
          : church
      )
    );
  };

  /** Removes one feedback comment from a church (Kanban story #54). */
  const handleDeleteFeedback = (id: string, index: number) => {
  // Forget who wrote this comment too, so the remaining authors stay lined up (story #139).
    setFeedbackAuthors((prev) => {
      const list = [...(prev[id] ?? [])];
      list.splice(index, 1);
      return { ...prev, [id]: list };
    });
    setChurches((prevChurches) =>
      prevChurches.map((church) =>
        church.id === id
          ? {
              ...church,
              userFeedback: church.userFeedback.filter((_, i) => i !== index),
            }
          : church
      )
    );
  };

  /** True only if the signed-in student wrote this comment, so only they can edit or delete it (story #139). */
  const canModifyFeedback = (id: string, index: number) => {
    const author = feedbackAuthors[id]?.[index];
    return !!author && author === username.trim().toLowerCase();
  };



  // Turns a list of names into filter chips whose value and testID key are the name itself.
  const toFilterOptions = (names: string[]): FilterOption<string>[] =>
    names.map((name) => ({ label: name, value: name, key: name }));

  const denominationOptions = toFilterOptions([
    "All",
    ...new Set(churches.map((church) => church.denomination)),
  ]);
  const worshipStyleOptions = toFilterOptions([
    "All",
    ...new Set(churches.map((church) => church.worshipStyle)),
  ]);
  // Fixed order, so the buttons always read Small, Medium, Large (story #121).
  const sizeOptions = toFilterOptions(["All", "Small", "Medium", "Large"]);
  const distanceOptions: FilterOption<number | null>[] = DISTANCE_OPTIONS.map((option) => ({
    label: option.label,
    value: option.miles,
    key: `${option.miles ?? "any"}`,
  }));

  // Churches shown in the directory. Both views use the search box (name or ZIP; empty matches
  // everything). The all-churches view also applies the denomination, worship style and
  // distance filters. The favorites view shows every saved church that matches the search.
  const filteredChurches = churches.filter((church) => {
    const query = searchQuery.toLowerCase().trim();
    const matchesSearch =
      church.name.toLowerCase().includes(query) || church.zipcode.includes(query);
    // The favorites view has no filter chips on screen, so a filter picked on the all-churches
    // view must not quietly hide saved churches here.
    if (showOnlyFavorites) {
      return matchesSearch && favorites.includes(church.id);
    }
    const matchesDenomination =
      selectedDenomination === "All" || church.denomination === selectedDenomination;
    const matchesWorshipStyle =
      selectedWorshipStyle === "All" || church.worshipStyle === selectedWorshipStyle;
    const matchesDistance = maxDistance === null || church.distanceMiles <= maxDistance;
    const matchesSize = selectedSize === "All" || church.size === selectedSize;
    return (
      matchesSearch &&
      matchesDenomination &&
      matchesWorshipStyle &&
      matchesDistance &&
      matchesSize
    );
  });

  // WELCOME SCREEN (Kanban story #37): the first thing a student sees. Continue goes to sign-in.
  if (!isLoggedIn && showWelcome) {
    return (
      <View style={styles.container}>
        <View style={styles.authCard} testID="welcome-screen">
          <Text style={styles.title}>Welcome to Church Match!</Text>
          <Text style={styles.subtitle}>
            We help college students find a church near campus that fits them. Answer a few
            questions and the app will suggest churches that match what you want.
          </Text>
          <TouchableOpacity
            style={styles.button}
            onPress={() => setShowWelcome(false)}
            testID="btn-continue"
          >
            <Text style={styles.buttonText}>Continue</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }
  // FORGOT PASSWORD (Kanban story #60)
  if (!isLoggedIn && showForgot) {
    return (
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.container}
      >
        <View style={styles.authCard}>
          <ForgotPassword onBack={() => setShowForgot(false)} />
        </View>
      </KeyboardAvoidingView>
    );
  }
  // PAGE 1: LANDING & LOGIN / REGISTER (User Story 1)
  if (!isLoggedIn) {
    return (
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.container}
      >
        <View style={styles.authCard}>
          <Text style={styles.title}>Find Your Community</Text>
          <Text style={styles.subtitle}>
            Connect with local churches across Grand Rapids, MI.
          </Text>

        

          <View style={styles.tabContainer}>
            <TouchableOpacity
              style={[styles.tab, !isRegistering && styles.activeTab]}
              onPress={() => setIsRegistering(false)}
              testID="tab-signin"
            >
              <Text style={!isRegistering ? styles.activeTabText : styles.tabText}>
                Sign In
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, isRegistering && styles.activeTab]}
              onPress={() => setIsRegistering(true)}
              testID="tab-register"
            >
              <Text style={isRegistering ? styles.activeTabText : styles.tabText}>
                Register
              </Text>
            </TouchableOpacity>
          </View>

          <TextInput
            style={styles.input}
            placeholder="Username"
            placeholderTextColor="#888"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            testID="input-username"
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor="#888"
            secureTextEntry
            value={password}
            onChangeText={(text) => { setPassword(text); setAuthError(''); }}
            testID="input-password"
          />
          {authError ? (
            <Text style={styles.errorText} testID="auth-error">
              {authError}
            </Text>
          ) : null}

          <TouchableOpacity style={styles.button} onPress={handleAuth} testID="btn-auth">
            <Text style={styles.buttonText}>
              {isRegistering ? 'Register & Continue' : 'Sign In'}
            </Text>
          </TouchableOpacity>

          
          <TouchableOpacity
            style={styles.howItWorksBtn}
            onPress={() => setShowForgot(true)}
            testID="btn-forgot-password"
          >
            <Text style={styles.howItWorksBtnText}>Forgot password?</Text>
          </TouchableOpacity>


          
          <TouchableOpacity
            style={styles.howItWorksBtn}
            onPress={() => setShowHowItWorks((prev) => !prev)}
            testID="btn-how-it-works"
          >
            <Text style={styles.howItWorksBtnText}>
              {showHowItWorks ? 'Hide how it works' : 'How does this app work?'}
            </Text>
          </TouchableOpacity>

          {showHowItWorks && (
            <View style={styles.howItWorksBox} testID="how-it-works-box">
              {HOW_IT_WORKS_STEPS.map((step, index) => (
                <Text key={step} style={styles.howItWorksStep}>
                  {index + 1}. {step}
                </Text>
              ))}
            </View>
          )}

        </View>
      </KeyboardAvoidingView>
    );
  }

  // Welcome + Account + Log Out bar, shared by the quiz, results and directory screens.
  const headerBar = (
    <View style={styles.headerBar}>
      <Text style={styles.welcomeText}>Welcome, {username}!</Text>
      <View style={styles.headerButtons}>
        <TouchableOpacity
          style={styles.accountBtn}
          onPress={() => setScreen("account")}
          testID="btn-account"
        >
          <Text style={styles.accountText}>Account</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  // The account page has its own Return Home and Log Out buttons, so it skips the header.
  // It sits above the loading check because it doesn't need church data.
  if (screen === "account") {
    return (
      <SafeAreaView style={styles.container}>
        <AccountScreen
          username={username}
          quizAnswers={quizAnswers}
          notificationsOn={notificationsOn}
          onNotificationsChange={setNotificationsOn}
          onReturnHome={() => setScreen("directory")}
          onLogout={handleLogout}
        />
      </SafeAreaView>
    );
  }

  // PREFERENCE QUIZ (SRS User Story 3)
  if (screen === 'quiz') {
    return (
      <SafeAreaView style={styles.container}>
        {headerBar}
        <PreferenceQuiz
          onSubmit={handleQuizSubmit}
          onSkip={handleQuizSkip}
          initialAnswers={quizAnswers ?? undefined}
        />
      </SafeAreaView>
    );
  }

  // Everything below needs church data. The quiz above doesn't, so it is never blocked.
  if (loading || error) {
    return (
      <SafeAreaView style={styles.container}>
        {headerBar}
        <View style={styles.statusBox}>
          {loading ? (
            <>
              <ActivityIndicator size="large" color="#1e3a8a" />
              <Text style={styles.statusText}>Loading churches...</Text>
            </>
          ) : (
            <>
              <Text style={styles.errorText} testID="load-error">
                {error}
              </Text>
              <TouchableOpacity style={styles.button} onPress={loadChurches} testID="btn-retry">
                <Text style={styles.buttonText}>Retry</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  // RECOMMENDED CHURCHES (SRS User Story 4).
  // Recomputed from the live `churches` state so feedback left here appears right away.
  // Without quizAnswers (shouldn't happen) this falls through to the directory.
  if (screen === 'results' && quizAnswers) {
    const { churches: recommendations, exactMatch } = recommendChurches(churches, quizAnswers);
    return (
      <SafeAreaView style={styles.container}>
        {headerBar}
        <QuizResults
          recommendations={recommendations}
          exactMatch={exactMatch}
          favorites={favorites}
          onToggleFavorite={toggleFavorite}
          onAddFeedback={handleAddFeedback}
          onReturnHome={() => setScreen('directory')}
          onRetakeQuiz={handleRetakeQuiz}
        />
      </SafeAreaView>
    );
  }

  // PAGE 2: CHURCH DIRECTORY, SEARCH, & FAVORITES (User Stories 2 & 3)
    return (
    <SafeAreaView style={styles.container}>
      {headerBar}

      {/* The search box and filters are the list's header, so they scroll away with the
          churches instead of staying pinned and covering most of a phone screen. */}
      <FlatList
        data={filteredChurches}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContainer}
        ListHeaderComponent={
          <View style={styles.searchContainer}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search by church name or ZIP code..."
              placeholderTextColor="#888"
              value={searchQuery}
              onChangeText={setSearchQuery}
              testID="input-search"
            />

            <View style={styles.filterRow}>
              <TouchableOpacity
                style={[styles.filterBtn, showOnlyFavorites && styles.filterBtnActive]}
                onPress={() => setShowOnlyFavorites((prev) => !prev)}
                testID="btn-toggle-favorites"
              >
                <Text
                  style={[styles.filterBtnText, showOnlyFavorites && styles.filterBtnTextActive]}
                >
                  {showOnlyFavorites ? "Show All Churches" : "My Favorites ★"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.updatePrefsBtn}
                onPress={handleRetakeQuiz}
                testID="btn-update-preferences"
              >
                <Text style={styles.updatePrefsText}>Update Preferences</Text>
              </TouchableOpacity>
            </View>

            {!showOnlyFavorites && (
              <View style={styles.filterGroups} testID="directory-filters">
                <FilterChipGroup
                  title="Denomination"
                  options={denominationOptions}
                  selected={selectedDenomination}
                  onSelect={setSelectedDenomination}
                  testIDPrefix="btn-denomination"
                />
                <FilterChipGroup
                  title="Worship style"
                  options={worshipStyleOptions}
                  selected={selectedWorshipStyle}
                  onSelect={setSelectedWorshipStyle}
                  testIDPrefix="btn-worship"
                />
                <FilterChipGroup
                  title="Distance"
                  options={distanceOptions}
                  selected={maxDistance}
                  onSelect={setMaxDistance}
                  testIDPrefix="btn-distance"
                />
                <FilterChipGroup
                  title="Church size"
                  options={sizeOptions}
                  selected={selectedSize}
                  onSelect={setSelectedSize}
                  testIDPrefix="btn-size"
                />
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            {showOnlyFavorites && favorites.length === 0
              ? "You haven't saved any churches yet."
              : "No churches found matching your criteria."}
          </Text>
        }
        renderItem={({ item }: { item: Church }) => (
          <ChurchCard
            church={item}
            isFavorite={favorites.includes(item.id)}
            onToggleFavorite={toggleFavorite}
            onAddFeedback={handleAddFeedback}
            onEditFeedback={handleEditFeedback}
            onDeleteFeedback={handleDeleteFeedback}
            canModifyFeedback={(index) => canModifyFeedback(item.id, index)}
          />
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f6f8' },
  authCard: {
    margin: 20,
    padding: 24,
    backgroundColor: '#fff',
    borderRadius: 12,
    marginTop: 'auto',
    marginBottom: 'auto',
    elevation: 3,
  },
  title: { fontSize: 24, fontWeight: 'bold', color: '#1e3a8a', textAlign: 'center' },
  subtitle: { fontSize: 14, color: '#666', textAlign: 'center', marginVertical: 8 },
  tabContainer: {
    flexDirection: 'row',
    marginVertical: 16,
    borderBottomWidth: 1,
    borderColor: '#ddd',
  },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center' },
  activeTab: { borderBottomWidth: 2, borderColor: '#1e3a8a' },
  tabText: { color: '#666', fontWeight: '600' },
  activeTabText: { color: '#1e3a8a', fontWeight: 'bold' },
  input: {
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#ccc',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
  },
  button: {
    backgroundColor: '#1e3a8a',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  headerBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#fff',
  },
  welcomeText: { fontSize: 16, fontWeight: '600', color: '#333' },
  logoutBtn: {
    backgroundColor: '#ef4444',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  logoutText: { color: '#fff', fontWeight: 'bold' },
  headerButtons: { flexDirection: "row", alignItems: "center", gap: 8 },
  accountBtn: {
    backgroundColor: "#1e3a8a",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  accountText: { color: "#fff", fontWeight: "bold" },
  searchContainer: { paddingTop: 16, paddingBottom: 8 },
  searchInput: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ddd',
    padding: 12,
    borderRadius: 8,
    fontSize: 15,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    flexWrap: 'wrap',
    gap: 8,
  },
  filterBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: '#e5e7eb',
    alignSelf: 'flex-start',
  },
  filterBtnActive: { backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#f59e0b' },
  filterBtnText: { color: '#374151', fontSize: 13, fontWeight: '600' },
  filterBtnTextActive: { color: '#d97706' },
  updatePrefsBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: '#1e3a8a',
    alignSelf: 'flex-start',
  },
  updatePrefsText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  filterGroups: { marginTop: 16, gap: 14 },
  howItWorksBtn: { marginTop: 12, alignItems: 'center' },
  howItWorksBtnText: { color: '#1e3a8a', fontWeight: '600' },
  howItWorksBox: { marginTop: 12, padding: 12, backgroundColor: '#f9fafb', borderRadius: 8 },
  howItWorksStep: { color: '#374151', marginBottom: 6 },

  listContainer: { paddingHorizontal: 16, paddingBottom: 20 },
  statusBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  statusText: { marginTop: 12, color: '#4b5563' },
  errorText: { color: '#dc2626', fontWeight: '600', marginBottom: 12, textAlign: 'center' },
  emptyText: { textAlign: 'center', marginTop: 24, color: '#888', fontStyle: 'italic' },
});