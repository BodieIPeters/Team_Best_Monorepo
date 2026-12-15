import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import HomeScreen from '@/app/index';
import { getChurches } from '@/api/churches';
import { MOCK_CHURCHES } from '@/constants/mockChurches';

jest.mock('@/api/churches');

// A church that already has a sample comment, so we can check "someone else's comment".
const church = MOCK_CHURCHES.find((c) => c.userFeedback.length > 0)!;
const sampleIndex = 0;
const newIndex = church.userFeedback.length; // where a newly added comment will sit

describe('Only the author can edit or delete a comment (story #139)', () => {
  beforeEach(() => {
    (getChurches as jest.Mock).mockResolvedValue(MOCK_CHURCHES);
  });

  // Signs in with the username and gets to the church list (skipping the quiz if it shows).
  async function signInAs(utils: ReturnType<typeof render>, name: string) {
    if (utils.queryByTestId('btn-continue')) {
      fireEvent.press(utils.getByTestId('btn-continue'));
    }
    fireEvent.changeText(utils.getByTestId('input-username'), name);
    fireEvent.press(utils.getByTestId('btn-auth'));
    if (utils.queryByTestId('btn-skip-quiz')) {
      fireEvent.press(utils.getByTestId('btn-skip-quiz'));
    }
    await waitFor(() => expect(utils.getByTestId(`church-card-${church.id}`)).toBeTruthy());
  }

  function addComment(utils: ReturnType<typeof render>, text: string) {
    fireEvent.press(utils.getByTestId(`toggle-feedback-${church.id}`));
    fireEvent.changeText(utils.getByTestId(`feedback-input-${church.id}`), text);
    fireEvent.press(utils.getByTestId(`submit-feedback-${church.id}`));
  }

  test('a sample comment from someone else has no Edit or Delete', async () => {
    const utils = render(<HomeScreen />);
    await signInAs(utils, 'ama');

    expect(utils.queryByTestId(`edit-feedback-${church.id}-${sampleIndex}`)).toBeNull();
    expect(utils.queryByTestId(`delete-feedback-${church.id}-${sampleIndex}`)).toBeNull();
  });

  test('your own new comment has Edit and Delete', async () => {
    const utils = render(<HomeScreen />);
    await signInAs(utils, 'ama');
    addComment(utils, 'Loved the service');

    expect(utils.getByTestId(`edit-feedback-${church.id}-${newIndex}`)).toBeTruthy();
    expect(utils.getByTestId(`delete-feedback-${church.id}-${newIndex}`)).toBeTruthy();
  });

  test('another student cannot edit or delete your comment, but you still can after logging back in', async () => {
    const utils = render(<HomeScreen />);
    await signInAs(utils, 'ama');
    addComment(utils, 'Loved the service');

    fireEvent.press(utils.getByText('Log Out'));
    await signInAs(utils, 'vitus');
    expect(utils.queryByTestId(`edit-feedback-${church.id}-${newIndex}`)).toBeNull();
    expect(utils.queryByTestId(`delete-feedback-${church.id}-${newIndex}`)).toBeNull();

    fireEvent.press(utils.getByText('Log Out'));
    await signInAs(utils, 'ama');
    expect(utils.getByTestId(`edit-feedback-${church.id}-${newIndex}`)).toBeTruthy();
  });
});