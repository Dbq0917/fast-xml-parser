'use strict';

import XMLParser from './xmlparser/XMLParser.js';
import buildLosslessXml from './xmlbuilder/losslessJs2Xml.js';

/**
 * Options forced on so an XML document can be rebuilt exactly as it was read.
 * Users may still pass options that do not change the textual representation
 * (unpairedTags, stopNodes, maxNestedTags, ...); anything that drops or
 * rewrites source content is overridden here.
 */
const LOSSLESS_PARSER_OPTIONS = {
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: false,
  parseTagValue: false,
  parseAttributeValue: false,
  processEntities: false,
  htmlEntities: false,
  commentPropName: '#comment',
  cdataPropName: '#cdata',
  preserveSelfClosing: true,
  alwaysCreateTextNode: false
};

const LOSSLESS_BUILDER_OPTIONS = {
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  commentPropName: '#comment',
  cdataPropName: '#cdata'
};

/**
 * XMLParser preconfigured for lossless round-trips. The parsed value is an
 * ordered tree that keeps comments, CDATA sections, inter-tag whitespace and
 * self-closing tag information.
 */
export class LosslessXMLParser extends XMLParser {
  constructor(options) {
    super(Object.assign({}, options, LOSSLESS_PARSER_OPTIONS));
  }
}

/**
 * Rebuilds XML from the ordered tree produced by LosslessXMLParser without
 * reformatting or re-escaping anything.
 */
export class LosslessXMLBuilder {
  constructor(options) {
    this.options = Object.assign({}, LOSSLESS_BUILDER_OPTIONS, options);
  }

  build(orderedObj) {
    return buildLosslessXml(orderedObj, this.options);
  }
}

/**
 * Parse XML and build it back in one call. The returned string preserves
 * comments, self-closing syntax, whitespace/newlines and attribute entity
 * references exactly as they appeared in the input.
 *
 * @param {string|Uint8Array} xmlData
 * @param {object} [options] parser options that do not alter source text
 * @returns {string}
 */
export function losslessRoundTrip(xmlData, options) {
  const parser = new LosslessXMLParser(options);
  const builder = new LosslessXMLBuilder();
  return builder.build(parser.parse(xmlData));
}
