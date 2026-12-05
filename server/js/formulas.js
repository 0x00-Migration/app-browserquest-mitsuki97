
var Utils = require("./utils");

var Formulas = {};

Formulas.dmg = function(weaponLevel, armorLevel) {
    var dealt = weaponLevel * Utils.randomInt(5, 10),
        absorbed = armorLevel * Utils.randomInt(1, 3),
        dmg =  dealt - absorbed;
    
    //console.log("abs: "+absorbed+"   dealt: "+ dealt+"   dmg: "+ (dealt - absorbed));
    if(dmg <= 0) {
        return Utils.randomInt(0, 3);
    } else {
        return dmg;
    }
};

Formulas.hp = function(armorLevel) {
    // Guard against a missing/invalid armor level: NaN serializes as null over
    // the wire and the client treats null hitPoints as an instant death.
    var level = (typeof armorLevel === "number" && isFinite(armorLevel) && armorLevel > 0) ? armorLevel : 1;
    var hp = 80 + ((level - 1) * 30);
    return hp;
};

if(!(typeof exports === 'undefined')) {
    module.exports = Formulas;
}