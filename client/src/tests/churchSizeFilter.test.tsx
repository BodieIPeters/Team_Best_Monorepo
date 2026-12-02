/**
 * Tests for the church size filter in the directory (Kanban story #121).
 * Sizes in the sample data: Small = Madison Square, Mayflower. Medium = Cathedral, Crossroads.
 * Large = Calvary, Ada Bible.
 */
import { describe, test, expect, jest, beforeEach } from '@jest/globals';
import React from 'react';
import { render, fireEvent, act } from '@testing-library/react-native';
import HomeScreen from '../app/index';
import { getChurches } from '../api/churches';
import { MOCK_CHURCHES } from '../constants/mockChurches';

// Stand in for the server: getChurches resolves with the mock data instead of calling fetch.
jest.mock('../api/churches', () => ({ getChurches: jest.fn() }));
beforeEach(() => {
  jest.mocked(getChurches).mockResolvedValue(MOCK_CHURCHES);
});

/** Renders the app, signs in, skips the quiz, and waits for the directory to load. */
const openDirectory = async () => {
  const utils = render(<HomeScreen />);
  await act(async () => {}); // flush the resolved getChurches promise
  // If a welcome screen is showing first (story #37), tap Continue. Otherwise do nothing.
  const continueBtn = utils.queryByTestId('btn-continue');
  if (continueBtn) fireEvent.press(continueBtn);
  fireEvent.changeText(utils.getByPlaceholderText('Username'), 'SizeUser');
  fireEvent.press(utils.getByTestId('btn-auth'));
  fireEvent.press(utils.getByTestId('btn-skip-quiz'));
  await utils.findByPlaceholderText('Search by church name or ZIP code...');
  return utils;
};

describe('Church size filter (story #121)', () => {
  test('shows All, Small, Medium and Large buttons', async () => {
    const { getByTestId } = await openDirectory();

    expect(getByTestId('btn-size-All')).toBeTruthy();
    expect(getByTestId('btn-size-Small')).toBeTruthy();
    expect(getByTestId('btn-size-Medium')).toBeTruthy();
    expect(getByTestId('btn-size-Large')).toBeTruthy();
  });

  test('Small shows only small churches', async () => {
    const { getByTestId, getByText, queryByText } = await openDirectory();

    fireEvent.press(getByTestId('btn-size-Small'));

    expect(getByText('Madison Square Church')).toBeTruthy();
    expect(getByText('Mayflower Congregational Church')).toBeTruthy();
    expect(queryByText('Cathedral of St. Andrew')).toBeNull();
    expect(queryByText('Crossroads Bible Church')).toBeNull();
    expect(queryByText('Calvary Church')).toBeNull();
    expect(queryByText('Ada Bible Church (East Paris)')).toBeNull();
  });

  test('Large shows only large churches', async () => {
    const { getByTestId, getByText, queryByText } = await openDirectory();

    fireEvent.press(getByTestId('btn-size-Large'));

    expect(getByText('Calvary Church')).toBeTruthy();
    expect(getByText('Ada Bible Church (East Paris)')).toBeTruthy();
    expect(queryByText('Madison Square Church')).toBeNull();
    expect(queryByText('Cathedral of St. Andrew')).toBeNull();
  });

  test('pressing All brings every church back', async () => {
    const { getByTestId, getByText } = await openDirectory();

    fireEvent.press(getByTestId('btn-size-Small'));
    fireEvent.press(getByTestId('btn-size-All'));

    expect(getByText('Cathedral of St. Andrew')).toBeTruthy();
    expect(getByText('Madison Square Church')).toBeTruthy();
    expect(getByText('Calvary Church')).toBeTruthy();
  });

  test('size and denomination filters work together', async () => {
    const { getByTestId, getByText, queryByText } = await openDirectory();

    // Nondenominational churches are Crossroads (Medium), Calvary (Large) and Ada (Large).
    fireEvent.press(getByTestId('btn-denomination-Nondenominational'));
    fireEvent.press(getByTestId('btn-size-Medium'));

    expect(getByText('Crossroads Bible Church')).toBeTruthy();
    expect(queryByText('Calvary Church')).toBeNull();
    expect(queryByText('Ada Bible Church (East Paris)')).toBeNull();
    expect(queryByText('Cathedral of St. Andrew')).toBeNull();
  });
});