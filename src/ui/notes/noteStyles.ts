// Styles for reading-companion notes in the popup (ADR-0013). Same
// e-ink language as popupStyles: black on white, 1px borders, no fills
// except the selected chip.

import {StyleSheet} from 'react-native';

export const noteStyles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginBottom: 8,
  },
  categoryChip: {
    marginLeft: 8,
    fontSize: 14,
    fontStyle: 'italic',
    color: '#000000',
  },
  word: {
    fontSize: 19,
    lineHeight: 26,
    fontWeight: '700',
    color: '#000000',
    marginBottom: 4,
  },
  also: {
    fontSize: 15,
    lineHeight: 21,
    color: '#333333',
    marginBottom: 6,
  },
  trail: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#dddddd',
    paddingTop: 6,
  },
  trailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 6,
  },
  trailPage: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
    color: '#000000',
    minWidth: 64,
    marginRight: 8,
    textDecorationLine: 'underline',
  },
  trailPageStatic: {
    fontSize: 15,
    lineHeight: 21,
    color: '#555555',
    minWidth: 64,
    marginRight: 8,
  },
  trailText: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    color: '#000000',
  },
  trailMeta: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
    fontStyle: 'italic',
    color: '#555555',
  },
  trailEdit: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  trailEditLabel: {
    fontSize: 16,
    color: '#000000',
  },
  laterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  laterText: {
    fontSize: 15,
    fontStyle: 'italic',
    color: '#555555',
    marginRight: 10,
  },
  buttonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 10,
  },
  button: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#000000',
    borderRadius: 4,
    marginRight: 8,
    marginTop: 6,
  },
  buttonDisabled: {
    borderColor: '#999999',
  },
  buttonLabel: {
    fontSize: 15,
    color: '#000000',
  },
  buttonLabelDisabled: {
    color: '#999999',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#000000',
    borderRadius: 16,
    marginRight: 8,
    marginTop: 6,
  },
  chipActive: {
    backgroundColor: '#000000',
  },
  chipLabel: {
    fontSize: 15,
    color: '#000000',
  },
  chipLabelActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  hint: {
    fontSize: 13,
    color: '#555555',
    marginTop: 4,
  },
  question: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000000',
    marginTop: 14,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#000000',
  },
  seriesNameInput: {
    marginTop: 8,
  },
  glossaryRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#dddddd',
  },
  rowTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#000000',
  },
  rowMeta: {
    fontSize: 14,
    fontStyle: 'italic',
    color: '#555555',
  },
  rowSummary: {
    fontSize: 15,
    lineHeight: 21,
    color: '#000000',
    marginTop: 2,
  },
  groupHeader: {
    marginTop: 14,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#000000',
  },
  groupTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#000000',
  },
  searchInput: {
    marginTop: 10,
  },
  unavailable: {
    marginTop: 12,
    fontSize: 15,
    fontStyle: 'italic',
    color: '#555555',
  },
});
