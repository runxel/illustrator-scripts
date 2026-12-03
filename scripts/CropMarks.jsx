//@target illustrator
// CropMarks.jsx
// Adobe Illustrator CS/CC script

// Draws crop and/or registration marks around the selected object(s).
// Adapted from the "CropMarks.jsx" sample script that ships with Adobe InDesign.

// Values can be entered in any unit (e.g. "3 mm", "0.125 in", "6 pt");
// plain numbers are read as points.

// test env: Adobe Illustrator 2022 on macOS
// 2026-12-02

// Lucas Becker
// https://github.com/runxel/illustrator-scripts
// This script is distributed under the MIT License.

// -------------------------------------------------
var LAYER_NAME = "Crop Marks";

main();
function main() {
	if (app.documents.length < 1) {
		alert("Please open a document, select an object, and try again.");
		return;
	}
	var doc = app.activeDocument;
	var sel = doc.selection;
	// While editing text, the selection is a TextRange instead of an array.
	if (!sel || sel.typename == "TextRange" || sel.length < 1) {
		alert("Please select one or more objects and try again.");
		return;
	}

	// Collect the bounds before anything in the document changes.
	var boundsList = [];
	for (var i = 0; i < sel.length; i++) {
		boundsList.push(getBounds(sel[i]));
	}

	var opts = showDialog();
	if (!opts) return;

	if (opts.entireSelection) {
		boundsList = [unionBounds(boundsList)];
	}

	var style = {
		width: opts.strokeWeight,
		color: getRegistrationColor(doc)
	};
	var layer = getMarksLayer(doc);

	for (var j = 0; j < boundsList.length; j++) {
		var grp = layer.groupItems.add();
		grp.name = "Crop Marks";
		if (opts.doCrop) drawCropMarks(grp, boundsList[j], opts, style);
		if (opts.doReg) drawRegMarks(grp, boundsList[j], opts, style);
	}
}

// ---- dialog ---------------------------------------

function showDialog() {
	var w = new Window("dialog", "Crop Marks");
	w.orientation = "column";
	w.alignChildren = "fill";

	// Crop marks
	var cropPanel = w.add("panel");
	cropPanel.alignChildren = "left";
	var cropCheck = cropPanel.add("checkbox", undefined, "Crop Marks");
	cropCheck.value = true;
	var cropLength = addField(cropPanel, "Length:", "6 pt");
	var cropOffset = addField(cropPanel, "Offset:", "3 pt");
	cropCheck.onClick = function () {
		cropLength.parent.enabled = cropOffset.parent.enabled = cropCheck.value;
	};

	// Registration marks
	var regPanel = w.add("panel");
	regPanel.alignChildren = "left";
	var regCheck = regPanel.add("checkbox", undefined, "Registration Marks");
	regCheck.value = true;
	var regInner = addField(regPanel, "Inside Radius:", "2 pt");
	var regOuter = addField(regPanel, "Outside Radius:", "4 pt");
	var regOffset = addField(regPanel, "Offset:", "3 pt");
	regCheck.onClick = function () {
		regInner.parent.enabled = regOuter.parent.enabled = regOffset.parent.enabled = regCheck.value;
	};

	// Shared options
	var optPanel = w.add("panel", undefined, "Options");
	optPanel.alignChildren = "left";
	var strokeField = addField(optPanel, "Stroke Weight:", "0.25 pt");
	var rangeGroup = optPanel.add("group");
	rangeGroup.orientation = "column";
	rangeGroup.alignChildren = "left";
	rangeGroup.add("statictext", undefined, "Draw Marks Around:");
	var eachRadio = rangeGroup.add("radiobutton", undefined, "Each Object");
	var entireRadio = rangeGroup.add("radiobutton", undefined, "Entire Selection");
	eachRadio.value = true;

	// Buttons
	var btnGroup = w.add("group");
	btnGroup.alignment = "right";
	btnGroup.add("button", undefined, "Cancel", { name: "cancel" });
	var okBtn = btnGroup.add("button", undefined, "OK", { name: "ok" });

	var result = null;
	okBtn.onClick = function () {
		if (!cropCheck.value && !regCheck.value) {
			alert("No printer's marks were selected.");
			return;
		}
		try {
			result = {
				doCrop: cropCheck.value,
				doReg: regCheck.value,
				cropLength: readValue(cropLength, "Length"),
				cropOffset: readValue(cropOffset, "Offset", true),
				regInner: readValue(regInner, "Inside Radius"),
				regOuter: readValue(regOuter, "Outside Radius"),
				regOffset: readValue(regOffset, "Offset", true),
				strokeWeight: readValue(strokeField, "Stroke Weight"),
				entireSelection: entireRadio.value
			};
			if (result.strokeWeight <= 0) throw "Stroke Weight must be greater than 0.";
		}
		catch (e) {
			result = null;
			alert(e);
			return;
		}
		w.close(1);
	};

	if (w.show() != 1) return null;
	return result;
}

function addField(parent, label, value) {
	var g = parent.add("group");
	var st = g.add("statictext", undefined, label);
	st.preferredSize.width = 95;
	var et = g.add("edittext", undefined, value);
	et.characters = 8;
	return et;
}

// Reads a measurement such as "3 mm" or "0,5in" and returns it in points.
// Negative numbers are only accepted when allowNegative is set (offsets).
function readValue(field, label, allowNegative) {
	var m = /^\s*(-?\d*[.,]?\d+)\s*([a-z]*)\s*$/i.exec(field.text);
	if (m) {
		var num = parseFloat(m[1].replace(",", "."));
		if (num < 0 && !allowNegative) throw "\"" + label + "\" must not be negative.";
		var unit = m[2] ? m[2].toLowerCase() : "pt";
		var uv = new UnitValue(num, unit);
		if (uv.type != "?") return uv.as("pt");
	}
	throw "Invalid value for \"" + label + "\": " + field.text;
}

// ---- document helpers -----------------------------

// Illustrator bounds are [left, top, right, bottom] with y increasing upwards.
// For clipping groups use the clipping path, not the (hidden) clipped art.
function getBounds(item) {
	if (item.typename == "GroupItem" && item.clipped) {
		for (var i = 0; i < item.pageItems.length; i++) {
			var p = item.pageItems[i];
			if (p.typename == "PathItem" && p.clipping) return p.geometricBounds;
			if (p.typename == "CompoundPathItem" && p.pathItems.length > 0 && p.pathItems[0].clipping) {
				return p.geometricBounds;
			}
		}
	}
	return item.visibleBounds;
}

function unionBounds(list) {
	var u = list[0].slice(0);
	for (var i = 1; i < list.length; i++) {
		var b = list[i];
		if (b[0] < u[0]) u[0] = b[0];
		if (b[1] > u[1]) u[1] = b[1];
		if (b[2] > u[2]) u[2] = b[2];
		if (b[3] < u[3]) u[3] = b[3];
	}
	return u;
}

function getMarksLayer(doc) {
	var layer;
	try {
		layer = doc.layers.getByName(LAYER_NAME);
	}
	catch (e) {
		layer = doc.layers.add();
		layer.name = LAYER_NAME;
	}
	layer.locked = false;
	layer.visible = true;
	return layer;
}

// The registration swatch name is localized, so look it up by its color type.
function getRegistrationColor(doc) {
	for (var i = 0; i < doc.spots.length; i++) {
		try {
			if (doc.spots[i].colorType == ColorModel.REGISTRATION) {
				var c = new SpotColor();
				c.spot = doc.spots[i];
				c.tint = 100;
				return c;
			}
		}
		catch (e) { }
	}
	// Fallback: rich black / black.
	if (doc.documentColorSpace == DocumentColorSpace.CMYK) {
		var k = new CMYKColor();
		k.cyan = k.magenta = k.yellow = k.black = 100;
		return k;
	}
	var rgb = new RGBColor();
	rgb.red = rgb.green = rgb.blue = 0;
	return rgb;
}

// ---- drawing --------------------------------------

function drawCropMarks(container, b, o, style) {
	var left = b[0], top = b[1], right = b[2], bottom = b[3];
	var near = o.cropOffset;
	var far = o.cropOffset + o.cropLength;

	// [x, y, horizontal direction, vertical direction] per corner
	var corners = [
		[left, top, -1, 1],
		[right, top, 1, 1],
		[left, bottom, -1, -1],
		[right, bottom, 1, -1]
	];
	for (var i = 0; i < corners.length; i++) {
		var x = corners[i][0], y = corners[i][1];
		var dx = corners[i][2], dy = corners[i][3];
		drawLine(container, x + dx * near, y, x + dx * far, y, style);
		drawLine(container, x, y + dy * near, x, y + dy * far, style);
	}
}

function drawRegMarks(container, b, o, style) {
	var left = b[0], top = b[1], right = b[2], bottom = b[3];
	var cx = (left + right) / 2;
	var cy = (top + bottom) / 2;
	var dist = o.regOffset + o.regOuter; // distance from edge to target center

	drawTarget(container, cx, top + dist, o, style);    // top
	drawTarget(container, cx, bottom - dist, o, style); // bottom
	drawTarget(container, left - dist, cy, o, style);   // left
	drawTarget(container, right + dist, cy, o, style);  // right
}

function drawTarget(container, cx, cy, o, style) {
	var r = o.regInner, R = o.regOuter;
	if (r > 0) {
		var circle = container.pathItems.ellipse(cy + r, cx - r, 2 * r, 2 * r);
		applyStyle(circle, style);
	}
	drawLine(container, cx - R, cy, cx + R, cy, style);
	drawLine(container, cx, cy - R, cx, cy + R, style);
}

function drawLine(container, x1, y1, x2, y2, style) {
	var p = container.pathItems.add();
	p.setEntirePath([[x1, y1], [x2, y2]]);
	applyStyle(p, style);
}

function applyStyle(p, style) {
	p.filled = false;
	p.stroked = true;
	p.strokeWidth = style.width;
	p.strokeColor = style.color;
	p.strokeDashes = [];
}
