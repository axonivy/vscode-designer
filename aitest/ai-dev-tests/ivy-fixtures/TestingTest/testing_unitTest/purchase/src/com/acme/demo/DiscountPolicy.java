package com.acme.demo;

import ch.ivyteam.ivy.environment.Ivy;

public class DiscountPolicy {

  public int getDiscountPercentage() {
    var promotion = Integer.parseInt(Ivy.var().get("PromotionalDiscount"));
    return Math.max(membershipDiscount(), promotion);
  }

  private int membershipDiscount() {
    var user = Ivy.session().getSessionUser();
    if (user.has().role("Gold")) {
      return 10;
    }
    if (user.has().role("Silver")) {
      return 5;
    }
    return 0;
  }
}
