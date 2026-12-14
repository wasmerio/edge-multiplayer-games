// The registry of challenge rules. Append only: a challenge's index is its id on the wire and in saves.
import { validate } from "./contract.js";
import doorbell from "./doorbell/rules.js";
import hohoho from "./hohoho/rules.js";
import wishlist from "./wishlist/rules.js";
import statues from "./statues/rules.js";
import windowLights from "./window-lights/rules.js";
import fullHouse from "./full-house/rules.js";
import oddOneOut from "./odd-one-out/rules.js";
import cookieJar from "./cookie-jar/rules.js";
import santasList from "./santas-list/rules.js";
import gardenMaze from "./garden-maze/rules.js";
import rebuildTheSnowman from "./rebuild-the-snowman/rules.js";
import lastSnowball from "./last-snowball/rules.js";
import laaOrShh from "./laa-or-shh/rules.js";
import mountainEcho from "./mountain-echo/rules.js";
import chimneyShot from "./chimney-shot/rules.js";
import blowUpSnowman from "./blow-up-snowman/rules.js";
import singOrDance from "./sing-or-dance/rules.js";
import fireworkWhoosh from "./firework-whoosh/rules.js";
import howManyDancers from "./how-many-dancers/rules.js";
import iceFishing from "./ice-fishing/rules.js";
import heaveHo from "./heave-ho/rules.js";
import rockTheCradle from "./rock-the-cradle/rules.js";
import evenLights from "./even-lights/rules.js";
import snapSocks from "./snap-socks/rules.js";
import sortTheMail from "./sort-the-mail/rules.js";
import followTheRobin from "./follow-the-robin/rules.js";
import exactChange from "./exact-change/rules.js";
import rightDoor from "./right-door/rules.js";
import oddCaroller from "./odd-caroller/rules.js";
import wrongLabel from "./wrong-label/rules.js";
import bareThermometer from "./bare-thermometer/rules.js";
import whoseParcel from "./whose-parcel/rules.js";
import heavyParcel from "./heavy-parcel/rules.js";
import deliveryRoute from "./delivery-route/rules.js";
import cookieCutter from "./cookie-cutter/rules.js";
import passTheBeat from "./pass-the-beat/rules.js";
import busyElf from "./busy-elf/rules.js";
import frostyWindow from "./frosty-window/rules.js";
import stirTheCocoa from "./stir-the-cocoa/rules.js";
import flagLetters from "./flag-letters/rules.js";
import herdTheReindeer from "./herd-the-reindeer/rules.js";
import fourCandles from "./four-candles/rules.js";
import oneStepBehind from "./one-step-behind/rules.js";
import sleighInTunnel from "./sleigh-in-tunnel/rules.js";
import lanternFloat from "./lantern-float/rules.js";
import cocoaPour from "./cocoa-pour/rules.js";
import catchTheCat from "./catch-the-cat/rules.js";
import jumbledWish from "./jumbled-wish/rules.js";
import whatsMissing from "./whats-missing/rules.js";
import gateCode from "./gate-code/rules.js";
import iceTheBiscuit from "./ice-the-biscuit/rules.js";
import mittenPairs from "./mitten-pairs/rules.js";
import fingerTangle from "./finger-tangle/rules.js";
import cocoaPipes from "./cocoa-pipes/rules.js";
import sameThought from "./same-thought/rules.js";
import dingDongEcho from "./ding-dong-echo/rules.js";
import windowWaves from "./window-waves/rules.js";
import softLullaby from "./soft-lullaby/rules.js";
import neighbourSays from "./neighbour-says/rules.js";
import somethingRed from "./something-red/rules.js";
import blindSleigh from "./blind-sleigh/rules.js";
import oneNote from "./one-note/rules.js";
import frostedWord from "./frosted-word/rules.js";
import passTheLantern from "./pass-the-lantern/rules.js";
import threeHats from "./three-hats/rules.js";
import huntTheKey from "./hunt-the-key/rules.js";
import oneByOne from "./one-by-one/rules.js";
import gossipFence from "./gossip-fence/rules.js";
import jingleCount from "./jingle-count/rules.js";
import giftWorkshop from "./gift-workshop/rules.js";
import catchTheSnowball from "./catch-the-snowball/rules.js";
import noRepeats from "./no-repeats/rules.js";
import fuseBox from "./fuse-box/rules.js";
import lanternSearch from "./lantern-search/rules.js";
import sledRun from "./sled-run/rules.js";
import holdYourNote from "./hold-your-note/rules.js";
import giantAndMouse from "./giant-and-mouse/rules.js";
import owlPost from "./owl-post/rules.js";
import clapTheWord from "./clap-the-word/rules.js";
import cuckooClock from "./cuckoo-clock/rules.js";
import countToTen from "./count-to-ten/rules.js";
import sleepingDog from "./sleeping-dog/rules.js";
import roastChestnuts from "./roast-chestnuts/rules.js";
import readItOut from "./read-it-out/rules.js";
import secretNote from "./secret-note/rules.js";
import twoGiftsAgo from "./two-gifts-ago/rules.js";
import mittenHeap from "./mitten-heap/rules.js";
import tangledLights from "./tangled-lights/rules.js";
import snowflakeFold from "./snowflake-fold/rules.js";
import shovelTheYard from "./shovel-the-yard/rules.js";
import frozenPond from "./frozen-pond/rules.js";
import coatCheck from "./coat-check/rules.js";
import snowballJuggle from "./snowball-juggle/rules.js";
import starJumps from "./star-jumps/rules.js";
import snowCharades from "./snow-charades/rules.js";
import familyPhoto from "./family-photo/rules.js";
import stampTheSnow from "./stamp-the-snow/rules.js";
import snowballLob from "./snowball-lob/rules.js";
import roundSnowball from "./round-snowball/rules.js";
import snowmanLineUp from "./snowman-line-up/rules.js";
import singTheVowels from "./sing-the-vowels/rules.js";
import ringAndHide from "./ring-and-hide/rules.js";
import chestnutsPopping from "./chestnuts-popping/rules.js";
import hoistTheStar from "./hoist-the-star/rules.js";

export const REGISTRY = [
  doorbell, hohoho, wishlist, statues, windowLights, fullHouse, oddOneOut, cookieJar, santasList, gardenMaze,
  rebuildTheSnowman, lastSnowball, laaOrShh, mountainEcho, chimneyShot, blowUpSnowman, singOrDance, fireworkWhoosh,
  howManyDancers, iceFishing, heaveHo, rockTheCradle, evenLights, snapSocks, sortTheMail, followTheRobin,
  exactChange, rightDoor, oddCaroller, wrongLabel, bareThermometer, whoseParcel, heavyParcel, deliveryRoute,
  cookieCutter, passTheBeat, busyElf, frostyWindow, stirTheCocoa, flagLetters, herdTheReindeer, fourCandles,
  oneStepBehind, sleighInTunnel, lanternFloat, cocoaPour, catchTheCat, jumbledWish, whatsMissing, gateCode,
  iceTheBiscuit, mittenPairs, fingerTangle, cocoaPipes, sameThought, dingDongEcho, windowWaves, softLullaby,
  neighbourSays, somethingRed, blindSleigh, oneNote, frostedWord, passTheLantern, threeHats, huntTheKey, oneByOne,
  gossipFence, jingleCount, giftWorkshop, catchTheSnowball, noRepeats, fuseBox, lanternSearch, sledRun, holdYourNote,
  giantAndMouse, owlPost, clapTheWord, cuckooClock, countToTen, sleepingDog, roastChestnuts, readItOut, secretNote,
  twoGiftsAgo, mittenHeap, tangledLights, snowflakeFold, shovelTheYard, frozenPond, coatCheck, snowballJuggle,
  starJumps, snowCharades, familyPhoto, stampTheSnow, snowballLob, roundSnowball, snowmanLineUp, singTheVowels,
  ringAndHide, chestnutsPopping, hoistTheStar,
].map(validate);

export const indexOf = (id) => REGISTRY.findIndex((def) => def.id === id);
