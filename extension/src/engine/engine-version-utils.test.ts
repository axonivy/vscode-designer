import { describe, expect, test } from 'vitest';
import { defaultEngineVersion } from './engine-version-utils';

describe('defaultEngineVersion', () => {
  test('nightly', () => {
    expect(
      defaultEngineVersion({
        major: 14,
        minor: 0,
        patch: 2,
        isFinalRelease: false,
        isMilestone: false,
        milestone: 0
      })
    ).toEqual('nightly-14');
    expect(
      defaultEngineVersion({
        major: 15,
        minor: 1,
        patch: 0,
        isFinalRelease: false,
        isMilestone: false,
        milestone: 0
      })
    ).toEqual('nightly-15');
  });

  describe('exact', () => {
    test('milestone', () => {
      expect(
        defaultEngineVersion({
          major: 15,
          minor: 1,
          patch: 0,
          isFinalRelease: false,
          isMilestone: true,
          milestone: 1
        })
      ).toEqual('15.1.0-m1');
      expect(
        defaultEngineVersion({
          major: 17,
          minor: 2,
          patch: 1,
          isFinalRelease: false,
          isMilestone: true,
          milestone: 7
        })
      ).toEqual('17.2.1-m7');
    });

    test('finalRelease', () => {
      expect(
        defaultEngineVersion({
          major: 14,
          minor: 0,
          patch: 3,
          isFinalRelease: true,
          isMilestone: false,
          milestone: 0
        })
      ).toEqual('14.0.3');
      expect(
        defaultEngineVersion({
          major: 16,
          minor: 0,
          patch: 7,
          isFinalRelease: true,
          isMilestone: false,
          milestone: 0
        })
      ).toEqual('16.0.7');
    });
  });
});
