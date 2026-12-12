'use strict';

import { SINGLE_QUOTED_ATTRS, BOOLEAN_ATTRS } from '../xmlparser/OrderedObjParser.js';

/**
 * Serialize an ordered JS tree (XMLParser with preserveOrder: true) back to
 * XML without altering the source representation.
 *
 * The tree uses the same conventions as OrderedObjParser:
 *   - each node is { [tagName]: childArray, [":@"]: attrs, [":#"]: true }
 *   - text nodes are     { [textNodeName]: "..." }
 *   - comments are       { [commentPropName]: [{ [textNodeName]: "..." }] }
 *   - CDATA sections are { [cdataPropName]: [{ [textNodeName]: "..." }] }
 *   - PI/declaration tags start with "?"
 *
 * Values and attribute values are emitted verbatim: entities are neither
 * decoded while parsing nor re-encoded while building, so special characters
 * round-trip byte for byte.
 */

function propName(obj) {
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (key !== ":@" && key !== ":#" && key !== ":?") return key;
  }
}

function attrsToStr(attrMap, prefix) {
  if (!attrMap) return "";
  const singleQuoted = attrMap[SINGLE_QUOTED_ATTRS];
  const booleanAttrs = attrMap[BOOLEAN_ATTRS];
  let result = "";
  for (const key in attrMap) {
    if (!Object.prototype.hasOwnProperty.call(attrMap, key)) continue;
    const name = key.startsWith(prefix) ? key.substring(prefix.length) : key;
    if (booleanAttrs && booleanAttrs.indexOf(key) !== -1) {
      result += ` ${name}`;
      continue;
    }
    const quote = singleQuoted && singleQuoted.indexOf(key) !== -1 ? "'" : '"';
    result += ` ${name}=${quote}${attrMap[key]}${quote}`;
  }
  return result;
}

function serialize(arr, options) {
  let xmlStr = "";
  if (!Array.isArray(arr)) return xmlStr;

  for (let i = 0; i < arr.length; i++) {
    const node = arr[i];
    const name = propName(node);
    if (name === undefined) continue;

    if (name === options.textNodeName) {
      xmlStr += node[name];
      continue;
    }

    if (name === options.commentPropName) {
      const entries = node[name];
      for (let j = 0; j < entries.length; j++) {
        xmlStr += `<!--${entries[j][options.textNodeName]}-->`;
      }
      continue;
    }

    if (name === options.cdataPropName) {
      const entries = node[name];
      for (let j = 0; j < entries.length; j++) {
        xmlStr += `<![CDATA[${entries[j][options.textNodeName]}]]>`;
      }
      continue;
    }

    const attrStr = attrsToStr(node[":@"], options.attributeNamePrefix);

    if (name[0] === "?") {
      if (node[":?"]) {
        xmlStr += `<${name} ${node[":?"]}?>`;
      } else {
        xmlStr += `<${name}${attrStr}?>`;
      }
      continue;
    }

    const content = serialize(node[name], options);
    if (node[":#"] === true) {
      xmlStr += `<${name}${attrStr}/>`;
    } else if (node[":#"] !== undefined) {
      xmlStr += `<${name}${attrStr}${node[":#"]}/>`;
    } else {
      xmlStr += `<${name}${attrStr}>${content}</${name}>`;
    }
  }
  return xmlStr;
}

export default function buildLosslessXml(orderedObj, options) {
  return serialize(orderedObj, options);
}
