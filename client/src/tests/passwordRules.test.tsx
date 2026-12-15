import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import HomeScreen from '@/app/index';
import { getChurches } from '@/api/churches';
import { MOCK_CHURCHES } from '@/constants/mockChurches';

jest.mock('@/api/churches');

describe('Password rules (story #137)', () => {
  beforeEach(() => {
    (getChurches as jest.Mock).mockResolvedValue(MOCK_CHURCHES);
  });

  // Opens the app and gets past the welcome screen to the sign-in form.
  async function openSignIn() {
    const utils = render(<HomeScreen />);
    await waitFor(() => expect(getChurches).toHaveBeenCalled());
    fireEvent.press(utils.getByTestId('btn-continue'));
    return utils;
  }

  test('a password of only spaces is rejected with a message', async () => {
    const { getByTestId, getByText, queryByTestId } = await openSignIn();

    fireEvent.changeText(getByTestId('input-username'), 'tester');
    fireEvent.changeText(getByTestId('input-password'), '      ');
    fireEvent.press(getByTestId('btn-auth'));

    expect(getByText("Password can't be only spaces.")).toBeTruthy();
    expect(getByTestId('input-username')).toBeTruthy(); // still on the sign-in screen
    expect(queryByTestId('btn-account')).toBeNull(); // not signed in
  });

  test('a normal password still signs in', async () => {
    const { getByTestId, queryByTestId } = await openSignIn();

    fireEvent.changeText(getByTestId('input-username'), 'tester');
    fireEvent.changeText(getByTestId('input-password'), 'demo123');
    fireEvent.press(getByTestId('btn-auth'));

    expect(getByTestId('btn-account')).toBeTruthy(); // signed in
    expect(queryByTestId('auth-error')).toBeNull();
  });

  test('the message goes away when the student types a new password', async () => {
    const { getByTestId, queryByTestId } = await openSignIn();

    fireEvent.changeText(getByTestId('input-username'), 'tester');
    fireEvent.changeText(getByTestId('input-password'), '      ');
    fireEvent.press(getByTestId('btn-auth'));
    expect(getByTestId('auth-error')).toBeTruthy();

    fireEvent.changeText(getByTestId('input-password'), 'demo123');
    expect(queryByTestId('auth-error')).toBeNull();
  });
});